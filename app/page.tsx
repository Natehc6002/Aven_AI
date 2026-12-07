import { ChatInterface } from "@/components/chat-interface";

export default function Home() {
  return (
    <main className="h-screen bg-slate-50 dark:bg-[#070b14] text-slate-900 dark:text-slate-100 flex relative overflow-hidden">
      {/* Subtle ambient background glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-48 -right-40 w-96 h-96 bg-sky-500/10 rounded-full blur-[120px]" />
        <div className="absolute top-1/2 -left-48 w-96 h-96 bg-indigo-500/10 rounded-full blur-[130px]" />
      </div>

      <div className="flex-1 flex relative z-10 min-w-0">
        <ChatInterface />
      </div>
    </main>
  );
}
