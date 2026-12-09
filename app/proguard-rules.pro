# The page calls these by name through window.Native
-keepattributes JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Vosk binds its JNI functions through JNA, which finds classes, methods and fields by name
-keep class org.vosk.** { *; }
-keep class com.sun.jna.** { *; }
-keepclassmembers class * extends com.sun.jna.** { *; }
-dontwarn java.awt.**
-dontwarn com.sun.jna.**

# Services, receivers and the activity are kept through the manifest. Crash traces stay readable.
-keepattributes SourceFile,LineNumberTable
