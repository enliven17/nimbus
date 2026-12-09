package app.nimbus.launcher

import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.InputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.security.SecureRandom
import kotlin.concurrent.thread

/** MCP JSON-RPC over the tools list, independent of transport. */
class McpHandler(
    private val tools: () -> List<Tool>,
    private val onCall: (String, JSONObject) -> Unit = { _, _ -> },
) {
    /** Returns the response body, or null for notifications. */
    fun handle(body: String): String? {
        val req = JSONObject(body)
        if (!req.has("id")) return null
        val id = req.get("id")
        val params = req.optJSONObject("params") ?: JSONObject()
        return try {
            val result = when (val method = req.optString("method")) {
                "initialize" -> JSONObject()
                    .put("protocolVersion", params.optString("protocolVersion").ifEmpty { "2025-03-26" })
                    .put("capabilities", JSONObject().put("tools", JSONObject()))
                    .put("serverInfo", JSONObject().put("name", "phone").put("version", "0.1.0"))
                "ping" -> JSONObject()
                "tools/list" -> JSONObject().put("tools", JSONArray(tools().map {
                    JSONObject().put("name", it.name).put("description", it.description).put("inputSchema", it.schema)
                }))
                "tools/call" -> call(params)
                else -> return error(id, -32601, "Method not found: $method")
            }
            JSONObject().put("jsonrpc", "2.0").put("id", id).put("result", result).toString()
        } catch (e: Exception) {
            error(id, -32603, e.message ?: "Internal error")
        }
    }

    private fun call(params: JSONObject): JSONObject {
        val name = params.getString("name")
        val args = params.optJSONObject("arguments") ?: JSONObject()
        val tool = tools().firstOrNull { it.name == name } ?: throw IllegalArgumentException("Unknown tool $name")
        onCall(name, args)
        val (text, isError) = try {
            tool.run(args) to false
        } catch (e: Exception) {
            (e.message ?: e.javaClass.simpleName) to true
        }
        return JSONObject()
            .put("content", JSONArray().put(JSONObject().put("type", "text").put("text", text)))
            .put("isError", isError)
    }

    private fun error(id: Any, code: Int, message: String) = JSONObject()
        .put("jsonrpc", "2.0").put("id", id)
        .put("error", JSONObject().put("code", code).put("message", message)).toString()
}

/**
 * Streamable-HTTP MCP endpoint on loopback. The guest shares the phone's network, so Claude Code
 * reaches it at 127.0.0.1. A random path secret keeps other apps on the device out.
 */
class PhoneMcp(private val handler: McpHandler) {
    private val secret = ByteArray(16).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
    private val server = ServerSocket(0, 16, InetAddress.getByName("127.0.0.1"))
    val url = "http://127.0.0.1:${server.localPort}/mcp/$secret"

    fun start() = thread(name = "mcp", isDaemon = true) {
        while (!server.isClosed) {
            val socket = runCatching { server.accept() }.getOrNull() ?: continue
            thread(isDaemon = true) { socket.use { serve(it) } }
        }
    }

    private fun serve(socket: Socket) {
        socket.soTimeout = 30_000
        val input = BufferedInputStream(socket.getInputStream())
        val requestLine = readLine(input) ?: return
        val headers = generateSequence { readLine(input)?.takeIf { it.isNotEmpty() } }
            .associate { it.substringBefore(':').trim().lowercase() to it.substringAfter(':').trim() }
        val (method, path) = requestLine.split(' ').let { (it.getOrNull(0) ?: "") to (it.getOrNull(1) ?: "") }
        val out = socket.getOutputStream()
        fun respond(status: String, body: String = "") {
            val bytes = body.toByteArray()
            val type = if (body.isEmpty()) "" else "Content-Type: application/json\r\n"
            out.write("HTTP/1.1 $status\r\n${type}Content-Length: ${bytes.size}\r\nConnection: close\r\n\r\n".toByteArray())
            out.write(bytes)
            out.flush()
        }
        if (path != "/mcp/$secret") return respond("404 Not Found")
        if (method != "POST") return respond("405 Method Not Allowed")
        val length = headers["content-length"]?.toIntOrNull() ?: 0
        val body = String(input.readNBytesCompat(length))
        val reply = runCatching { handler.handle(body) }.getOrElse {
            return respond("400 Bad Request")
        }
        if (reply == null) respond("202 Accepted") else respond("200 OK", reply)
    }

    private fun readLine(input: InputStream): String? {
        val sb = StringBuilder()
        while (true) {
            val c = input.read()
            if (c < 0) return if (sb.isEmpty()) null else sb.toString()
            if (c == '\n'.code) return sb.toString().trimEnd('\r')
            sb.append(c.toChar())
        }
    }

    private fun InputStream.readNBytesCompat(n: Int): ByteArray {
        val buf = ByteArray(n)
        var off = 0
        while (off < n) {
            val r = read(buf, off, n - off)
            if (r < 0) break
            off += r
        }
        return buf
    }
}
