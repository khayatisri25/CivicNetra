import { useState, useRef, useEffect } from 'react';
import { X, Send, MessageCircle } from 'lucide-react';

/* ─────────────────────────────────────────────
   Pothole icon — a cracked road tile with a
   dark irregular "hole" in the middle so it
   reads instantly as a pothole, not a generic
   chat bubble.
───────────────────────────────────────────── */
function PotholeIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* road surface */}
      <rect x="2" y="2" width="44" height="44" rx="10" fill="#4b5563" />
      {/* road cracks */}
      <path d="M6 14 L16 20 L10 28" stroke="#6b7280" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <path d="M40 10 L34 18 L40 24" stroke="#6b7280" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <path d="M10 40 L18 34 L26 40" stroke="#6b7280" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      {/* pothole rim (lighter dirt edge) */}
      <path
        d="M24 10 C31 9 37 15 36 22 C39 26 36 33 30 34 C27 39 18 39 15 34 C9 33 8 25 12 20 C11 14 17 10 24 10 Z"
        fill="#78716c"
      />
      {/* pothole hole (dark) */}
      <path
        d="M24 13 C29.5 12.3 34 17 33 22 C35.5 25 33 30.5 28.5 31.3 C26 35 19 35 16.7 31.3 C12.3 30.5 11.5 24.5 14.5 21 C13.7 16.5 18.5 13.6 24 13 Z"
        fill="#1c1917"
      />
      {/* subtle inner shading for depth */}
      <ellipse cx="22" cy="21" rx="7" ry="5" fill="#000000" opacity="0.35" />
    </svg>
  );
}

/* ─────────────────────────────────────────────
   Simple FAQ-style assistant. Matches keywords
   in the user's message against a set of known
   CivicNetra topics so it can answer common
   questions without needing a backend change.
───────────────────────────────────────────── */
interface Message {
  role: 'bot' | 'user';
  text: string;
}

const FAQ: Array<{ keywords: string[]; answer: string }> = [
  {
    keywords: ['report', 'submit', 'file a complaint', 'new complaint', 'raise'],
    answer:
      'To report an issue: go to "Report Issue" in the top menu, take a photo (or upload one / pick a sample image), let the AI detect the category, confirm the details on the next screen, and hit "Submit Complaint". You\'ll get a Complaint ID right away.',
  },
  {
    keywords: ['track', 'status', 'where is my complaint', 'progress'],
    answer:
      'You can track any complaint from "My Complaints" in the top menu. Each complaint moves through: Submitted → Verified → Assigned → In Progress → Resolved, and you\'ll get a notification every time the status changes.',
  },
  {
    keywords: ['point', 'reward', 'badge', 'bronze', 'silver', 'gold', 'platinum'],
    answer:
      'You earn 50 points once a complaint is verified and 50 more when it\'s resolved. Badges are based on total points: Bronze (0-99), Silver (100-249), Gold (250-499), Platinum (500+). Check "Rewards" for your full history.',
  },
  {
    keywords: ['category', 'categories', 'type of issue', 'pothole', 'garbage', 'streetlight', 'waterlogging', 'tree', 'road'],
    answer:
      'CivicNetra currently supports these issue types: Pothole, Garbage, Broken Streetlight, Waterlogging, Fallen Tree, and Damaged Road. Our AI model tries to detect the right one automatically from your photo, but you can always change it before submitting.',
  },
  {
    keywords: ['priority'],
    answer:
      'Priority (Low / Medium / High) is auto-assigned based on the issue category, since some issues (like waterlogging or fallen trees) are more urgent than others. You\'ll see the suggested priority on the details screen.',
  },
  {
    keywords: ['login', 'log in', 'sign in', 'password', 'cant login', "can't login", 'register', 'sign up', 'account'],
    answer:
      "Having trouble signing in? Double-check your email and password, and make sure Caps Lock is off. If you're registering, your password needs 8+ characters with an uppercase letter, lowercase letter, number, and symbol. Still stuck? Reach out to your city's civic support team.",
  },
  {
    keywords: ['delete', 'remove complaint', 'cancel complaint'],
    answer:
      'Right now complaints can\'t be deleted from the portal once submitted, since they may already be assigned to an officer. If you filed one by mistake, please contact civic support and mention the Complaint ID.',
  },
  {
    keywords: ['notification', 'alert'],
    answer:
      'The bell icon in the top bar shows your notifications — you\'ll be notified when a complaint is verified, assigned, or resolved, and whenever you earn reward points.',
  },
  {
    keywords: ['admin', 'officer', 'authority', 'department'],
    answer:
      'Complaints are reviewed by city officers and admins through a separate Admin Dashboard. Once verified, they get assigned to the right department for resolution.',
  },
  {
    keywords: ['hi', 'hello', 'hey'],
    answer: 'Hi there! 👋 I\'m the CivicNetra assistant. Ask me about reporting issues, tracking complaints, rewards, or your account.',
  },
  {
    keywords: ['thank', 'thanks'],
    answer: "You're welcome! Let me know if there's anything else about CivicNetra I can help with.",
  },
];

function getBotReply(userText: string): string {
  const text = userText.toLowerCase();
  for (const entry of FAQ) {
    if (entry.keywords.some(k => text.includes(k))) {
      return entry.answer;
    }
  }
  return "I'm not totally sure about that one, but here's what I can help with: reporting an issue, tracking complaint status, reward points & badges, issue categories, or login/account questions. Try asking about one of those!";
}

export function PotholeChatbot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { role: 'bot', text: 'Hi! I\'m the CivicNetra assistant. Ask me anything about reporting issues, tracking complaints, or rewards.' },
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping, open]);

  function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;

    setMessages(prev => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setIsTyping(true);

    setTimeout(() => {
      setMessages(prev => [...prev, { role: 'bot', text: getBotReply(trimmed) }]);
      setIsTyping(false);
    }, 500 + Math.random() * 400);
  }

  return (
    <>
      {/* ── Floating launcher button ── */}
      <button
        onClick={() => setOpen(o => !o)}
        aria-label={open ? 'Close CivicNetra assistant' : 'Open CivicNetra assistant'}
        className={`fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full flex items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 ${
          open ? 'bg-primary' : 'bg-card'
        }`}
        style={{
          boxShadow: open
            ? '0 6px 20px rgba(0,0,0,0.35)'
            : '0 6px 18px rgba(0,0,0,0.25), 0 0 0 3px rgba(0,0,0,0.04)',
          border: open ? 'none' : '2px solid var(--border)',
        }}
        onMouseEnter={e => {
          if (!open) (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 8px 24px rgba(0,0,0,0.3), 0 0 0 4px rgba(59,130,246,0.25)';
        }}
        onMouseLeave={e => {
          if (!open) (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 6px 18px rgba(0,0,0,0.25), 0 0 0 3px rgba(0,0,0,0.04)';
        }}
      >
        {open ? <X className="w-6 h-6 text-white" /> : <PotholeIcon size={30} />}
      </button>

      {/* ── Chat panel ── */}
      {open && (
        <div
          className="fixed bottom-24 right-6 z-50 w-[92vw] max-w-sm h-[70vh] max-h-[520px] bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="bg-primary text-primary-foreground px-4 py-3 flex items-center gap-2 flex-shrink-0">
            <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold leading-tight">CivicNetra Assistant</p>
              <p className="text-[11px] text-primary-foreground/70 leading-tight">Ask me anything</p>
            </div>
            <button onClick={() => setOpen(false)} className="p-1 rounded-md hover:bg-white/10">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5 bg-background">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-primary text-primary-foreground rounded-br-sm'
                      : 'bg-secondary text-foreground rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {isTyping && (
              <div className="flex justify-start">
                <div className="bg-secondary text-foreground rounded-2xl rounded-bl-sm px-3 py-2 flex gap-1 items-center">
                  {[0, 1, 2].map(i => (
                    <span
                      key={i}
                      className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce"
                      style={{ animationDelay: `${i * 0.12}s` }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Quick suggestions */}
          <div className="px-3 pt-2 flex gap-1.5 flex-wrap flex-shrink-0">
            {['How do I report an issue?', 'How do rewards work?', 'Track my complaint'].map(q => (
              <button
                key={q}
                onClick={() => { setInput(''); setMessages(prev => [...prev, { role: 'user', text: q }]); setIsTyping(true); setTimeout(() => { setMessages(prev => [...prev, { role: 'bot', text: getBotReply(q) }]); setIsTyping(false); }, 500); }}
                className="text-[11px] px-2.5 py-1 rounded-full bg-secondary text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input */}
          <form onSubmit={handleSend} className="p-3 flex gap-2 border-t border-border flex-shrink-0">
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Type your question..."
              className="flex-1 px-3 py-2 rounded-lg border border-border bg-input-background text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              className="w-9 h-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center flex-shrink-0 hover:opacity-90 transition-opacity disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
