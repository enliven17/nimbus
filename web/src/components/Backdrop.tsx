/** Warm, slowly drifting wallpaper behind every screen. */
export default function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden" style={{ background: "linear-gradient(180deg,#f8eee7 0%,#f4e0d4 55%,#efd2c2 100%)" }}>
      <div className="absolute -right-24 -top-16 h-[340px] w-[340px] rounded-full opacity-70 blur-[70px] animate-[drift_18s_ease-in-out_infinite_alternate]" style={{ background: "radial-gradient(circle,#ffb38f 0%,rgba(255,179,143,0) 70%)" }} />
      <div className="absolute -left-28 top-[38%] h-[320px] w-[320px] rounded-full opacity-60 blur-[80px] animate-[drift_22s_ease-in-out_infinite_alternate-reverse]" style={{ background: "radial-gradient(circle,#ff9fb4 0%,rgba(255,159,180,0) 70%)" }} />
      <div className="absolute -bottom-24 left-[20%] h-[300px] w-[300px] rounded-full opacity-50 blur-[80px] animate-[drift_26s_ease-in-out_infinite_alternate]" style={{ background: "radial-gradient(circle,#c9e7c4 0%,rgba(201,231,196,0) 70%)" }} />
      <style>{`@keyframes drift{from{transform:translate3d(0,0,0) scale(1)}to{transform:translate3d(24px,-18px,0) scale(1.08)}}`}</style>
    </div>
  );
}
