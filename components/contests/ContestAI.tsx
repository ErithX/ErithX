"use client";

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ArrowUp, Minus, Maximize2, Minimize2, X, RotateCcw } from 'lucide-react';
import type { Contest } from '@/components/DsaContestCard';
import { useAuthStore } from '@/store/authStore';
import GlassBubbleIcon from '@/components/contests/GlassBubbleIcon';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

interface ContestAIProps {
  contests?: Contest[];
}

const API_BASE = (
  process.env.NEXT_PUBLIC_JARVICE_API_URL ||
  (process.env.NODE_ENV === 'development' ? 'http://localhost:8000' : '')
).replace(/\/+$/, '');
const SESSION_STORAGE_KEY = 'contest_ai_session_id';

type ViewerInput =
  | { type: 'guest' }
  | { userId: string; userName: string };

interface StreamPayload {
  sessionId?: string;
  message: string;
  type?: 'guest';
  userId?: string;
  userName?: string;
}

interface QuotaInfo {
  limit: number;
  used: number;
  remaining: number;
  resetsAt?: string;
}

interface StreamHandlers {
  onMeta?: (meta: {
    sessionId: string;
    cacheHit?: boolean;
    quota?: QuotaInfo;
  }) => void;
  onDelta: (text: string) => void;
  onDone?: (done: {
    sessionId: string;
    timestamp?: string;
    timingMs?: Record<string, number | null>;
  }) => void;
  onError?: (detail: string) => void;
}

class HttpStreamError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function streamContestMessage(
  payload: StreamPayload,
  handlers: StreamHandlers,
  signal?: AbortSignal
) {
  const res = await fetch(`${API_BASE}/api/sessions/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok || !res.body) {
    const errBody = await res.json().catch(() => ({}));
    const rawDetail =
      typeof errBody.detail === 'string'
        ? errBody.detail
        : typeof errBody.error?.message === 'string'
          ? errBody.error.message
          : JSON.stringify(errBody);
    throw new HttpStreamError(
      res.status,
      mapBackendErrorToUserMessage(res.status, rawDetail)
    );
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const processFrame = (frame: string) => {
    const lines = frame.split(/\r?\n/);
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const jsonStr = line.slice(6).trim();
      if (!jsonStr) continue;
      const evt = JSON.parse(jsonStr);
      if (evt.type === 'meta') handlers.onMeta?.(evt);
      else if (evt.type === 'delta' && typeof evt.text === 'string') {
        handlers.onDelta(evt.text);
      } else if (evt.type === 'done') handlers.onDone?.(evt);
      else if (evt.type === 'error') handlers.onError?.(evt.detail || '');
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() || '';
    for (const frame of frames) {
      if (frame.trim()) processFrame(frame);
    }
  }

  if (buffer.trim()) {
    processFrame(buffer);
  }
}

const EXAMPLE_QUERIES = [
  'Which upcoming contests are worth joining?',
  'What contests are live right now?',
  'Show beginner-friendly contests',
  'What is scheduled for this weekend?',
];

function mapBackendErrorToUserMessage(status: number, detail = ''): string {
  const lower = detail.toLowerCase();

  if (status === 429) {
    return "You've used all 4 chats for today. Come back after midnight IST to continue.";
  }
  if (
    status === 503 ||
    lower.includes('rate_limit_exceeded') ||
    lower.includes('groq') ||
    lower.includes('unavailable') ||
    lower.includes('high demand')
  ) {
    return "AI server is temporarily busy due to high traffic. Your daily chat limit wasn't used — please wait ~20 seconds and try again.";
  }
  if (status === 502) {
    return "Couldn't load live contest data right now. Please try again in a moment.";
  }
  if (status === 403) {
    return 'Your session changed. Starting a fresh chat...';
  }
  if (status === 404) {
    return 'This chat session expired. Starting a new chat.';
  }
  if (status === 400 || status === 422) {
    return 'Please enter a valid message.';
  }
  return 'Something went wrong on our side. Please try again.';
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokenRegex =
    /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)]+\)|https?:\/\/[^\s)]+)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-medium text-zinc-50">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-zinc-300">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.08] text-zinc-200 font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-zinc-100 underline decoration-zinc-600 underline-offset-4 hover:decoration-zinc-200 transition-colors"
        >
          {linkMatch[1]}
        </a>
      );
    }
    if (/^https?:\/\/[^\s)]+$/.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-zinc-100 underline decoration-zinc-600 underline-offset-4 hover:decoration-zinc-200 break-all transition-colors"
        >
          {part}
        </a>
      );
    }
    return part;
  });
}

function MarkdownMessage({ content }: { content: string }) {
  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let listItems: { ordered: boolean; text: string }[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const Tag = isOrdered ? 'ol' : 'ul';
    elements.push(
      <Tag
        key={`${keyPrefix}-list`}
        className={`my-1.5 pl-4 space-y-1 ${
          isOrdered ? 'list-decimal' : 'list-disc'
        } text-zinc-200`}
      >
        {listItems.map((item, i) => (
          <li key={i} className="leading-relaxed">
            {renderInlineMarkdown(item.text)}
          </li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      flushList(`line-${idx}`);
      return;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushList(`line-${idx}`);
      const level = headingMatch[1].length;
      const cls =
        level === 1
          ? 'text-sm font-bold text-white mt-2 mb-1'
          : level === 2
            ? 'text-[13px] font-semibold text-white mt-2 mb-1'
            : 'text-xs font-semibold text-emerald-300 mt-1.5 mb-0.5';
      elements.push(
        <div key={`h-${idx}`} className={cls}>
          {renderInlineMarkdown(headingMatch[2])}
        </div>
      );
      return;
    }

    const bulletMatch = trimmed.match(/^(?:[-*•])\s+(.+)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].ordered) flushList(`line-${idx}`);
      listItems.push({ ordered: false, text: bulletMatch[1] });
      return;
    }

    const orderedMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (orderedMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList(`line-${idx}`);
      listItems.push({ ordered: true, text: orderedMatch[1] });
      return;
    }

    flushList(`line-${idx}`);
    elements.push(
      <p key={`p-${idx}`} className="leading-relaxed my-1">
        {renderInlineMarkdown(trimmed)}
      </p>
    );
  });

  flushList('end');
  return <div className="space-y-0.5">{elements}</div>;
}

export default function ContestAI({ contests: _contests = [] }: ContestAIProps) {
  void _contests;
  const { user } = useAuthStore();
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isWaitingToken, setIsWaitingToken] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryPrompt, setRetryPrompt] = useState<string | null>(null);
  const [quota, setQuota] = useState<QuotaInfo | null>(null);
  const [isQuotaExhausted, setIsQuotaExhausted] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const viewer: ViewerInput = user
    ? {
        userId: user.id,
        userName:
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email?.split('@')[0] ||
          'Coder',
      }
    : { type: 'guest' };

  const viewerKey = user ? `reg:${user.id}` : 'guest';
  const prevViewerKeyRef = useRef(viewerKey);

  // Position state for dragging (bottom-right default)
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{
    isDragging: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({
    isDragging: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  const panelRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const msgIdRef = useRef(0);
  const streamAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen, isMinimized]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (isMaximized) return;
      // Ignore clicks on action buttons inside header
      if ((e.target as HTMLElement).closest('button')) return;

      const el = panelRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();

      dragRef.current = {
        isDragging: true,
        startX: e.clientX,
        startY: e.clientY,
        originX: rect.left,
        originY: rect.top,
        moved: false,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [isMaximized]
  );

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragRef.current.isDragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragRef.current.moved = true;
    }

    const el = panelRef.current;
    const width = el?.offsetWidth || 380;
    const height = el?.offsetHeight || 520;
    const maxX = Math.max(8, window.innerWidth - width - 8);
    const maxY = Math.max(8, window.innerHeight - height - 8);

    const nextX = Math.min(Math.max(8, dragRef.current.originX + dx), maxX);
    const nextY = Math.min(Math.max(8, dragRef.current.originY + dy), maxY);
    setPosition({ x: nextX, y: nextY });
  }, []);

  const handlePointerUp = useCallback(() => {
    dragRef.current.isDragging = false;
  }, []);

  // Reset session if viewer switches (guest <-> logged in or different user)
  useEffect(() => {
    if (prevViewerKeyRef.current !== viewerKey) {
      prevViewerKeyRef.current = viewerKey;
      streamAbortRef.current?.abort();
      const oldSessionId = sessionId || sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (oldSessionId && API_BASE) {
        fetch(`${API_BASE}/api/sessions/${encodeURIComponent(oldSessionId)}`, {
          method: 'DELETE',
        }).catch(() => {});
      }
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      setSessionId(null);
      setMessages([]);
      setErrorMsg(null);
      setRetryPrompt(null);
      setQuota(null);
      setIsQuotaExhausted(false);
      setIsLoading(false);
      setIsWaitingToken(false);
    }
  }, [viewerKey, sessionId]);

  // Pre-warm or restore session when chat opens
  useEffect(() => {
    if (!isOpen || sessionId || !API_BASE) return;

    let cancelled = false;
    const storedId = sessionStorage.getItem(SESSION_STORAGE_KEY);

    const bootstrapSession = async () => {
      if (storedId) {
        try {
          const res = await fetch(
            `${API_BASE}/api/sessions/${encodeURIComponent(storedId)}`
          );
          if (res.ok) {
            const data = await res.json();
            if (!cancelled) {
              setSessionId(storedId);
              if (Array.isArray(data.messages)) {
                setMessages(
                  data.messages.map((m: { role: 'user' | 'assistant'; content: string; timestamp?: string }, idx: number) => ({
                    id: `restored-${idx}`,
                    role: m.role,
                    content: m.content,
                    timestamp: m.timestamp
                      ? new Date(m.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '',
                  }))
                );
              }
              return;
            }
          }
          sessionStorage.removeItem(SESSION_STORAGE_KEY);
        } catch {
          sessionStorage.removeItem(SESSION_STORAGE_KEY);
        }
      }

      try {
        const res = await fetch(`${API_BASE}/api/sessions/init`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(viewer),
        });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data.sessionId) {
            setSessionId(data.sessionId);
            sessionStorage.setItem(SESSION_STORAGE_KEY, data.sessionId);
          }
        }
      } catch {
        // Lazy init on first /chat message will handle it
      }
    };

    bootstrapSession();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, viewerKey]);

  const sendMessage = async (text: string, isRetry = false) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading || isQuotaExhausted) return;
    if (!API_BASE) {
      setErrorMsg('Contest AI service is not configured in this environment.');
      return;
    }

    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    let userMsgId: string | null = null;
    if (!isRetry) {
      msgIdRef.current += 1;
      userMsgId = `u-${msgIdRef.current}`;
      const userMsg: ChatMessage = {
        id: userMsgId,
        role: 'user',
        content: trimmed,
        timestamp: nowTime,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
    }

    setErrorMsg(null);
    setRetryPrompt(null);
    setIsLoading(true);
    setIsWaitingToken(true);

    streamAbortRef.current?.abort();
    const controller = new AbortController();
    streamAbortRef.current = controller;

    msgIdRef.current += 1;
    const assistantMsgId = `a-${msgIdRef.current}`;
    let hasReceivedDelta = false;
    let streamErrored = false;

    const runStream = async (activeSessionId: string | null) => {
      await streamContestMessage(
        {
          message: trimmed,
          ...viewer,
          ...(activeSessionId ? { sessionId: activeSessionId } : {}),
        },
        {
          onMeta: (meta) => {
            if (meta.sessionId) {
              setSessionId(meta.sessionId);
              sessionStorage.setItem(SESSION_STORAGE_KEY, meta.sessionId);
            }
            if (meta.quota) {
              setQuota(meta.quota);
              setIsQuotaExhausted(meta.quota.remaining <= 0);
            }
          },
          onDelta: (deltaText) => {
            if (!deltaText) return;
            if (!hasReceivedDelta) {
              hasReceivedDelta = true;
              setIsWaitingToken(false);
              const fallbackTime = new Date().toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });
              setMessages((prev) => [
                ...prev,
                {
                  id: assistantMsgId,
                  role: 'assistant',
                  content: deltaText,
                  timestamp: fallbackTime,
                },
              ]);
            } else {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? { ...m, content: m.content + deltaText }
                    : m
                )
              );
            }
          },
          onDone: (done) => {
            if (done.sessionId) {
              setSessionId(done.sessionId);
              sessionStorage.setItem(SESSION_STORAGE_KEY, done.sessionId);
            }
            const formattedTime = done.timestamp
              ? new Date(done.timestamp).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : new Date().toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                });
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, timestamp: formattedTime } : m
              )
            );
          },
          onError: (detail) => {
            streamErrored = true;
            setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId));
            setErrorMsg(mapBackendErrorToUserMessage(503, detail));
            setRetryPrompt(trimmed);
            setQuota((prev) =>
              prev
                ? {
                    ...prev,
                    used: Math.max(0, prev.used - 1),
                    remaining: Math.min(prev.limit, prev.remaining + 1),
                  }
                : prev
            );
            setIsQuotaExhausted(false);
          },
        },
        controller.signal
      );
    };

    try {
      try {
        await runStream(sessionId);
      } catch (err) {
        if (
          err instanceof HttpStreamError &&
          (err.status === 403 || err.status === 404)
        ) {
          sessionStorage.removeItem(SESSION_STORAGE_KEY);
          setSessionId(null);
          await runStream(null);
        } else {
          throw err;
        }
      }

      if (!hasReceivedDelta && !streamErrored && !controller.signal.aborted) {
        setMessages((prev) => [
          ...prev,
          {
            id: assistantMsgId,
            role: 'assistant',
            content: 'No response was returned. Please try again.',
            timestamp: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
        ]);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof HttpStreamError) {
        if (err.status === 429) {
          setIsQuotaExhausted(true);
          setQuota((prev) =>
            prev ? { ...prev, remaining: 0, used: prev.limit } : prev
          );
          setRetryPrompt(null);
        } else if (err.status === 400 || err.status === 422) {
          if (userMsgId) {
            setMessages((prev) => prev.filter((m) => m.id !== userMsgId));
          }
          setInput(trimmed);
          setRetryPrompt(null);
        } else if (err.status === 503 || err.status === 502 || err.status >= 500) {
          setRetryPrompt(trimmed);
        }
        setErrorMsg(err.message);
      } else {
        setRetryPrompt(trimmed);
        setErrorMsg("Couldn't load live contest data right now. Please try again in a moment.");
      }
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
      setIsWaitingToken(false);
      setIsLoading(false);
    }
  };

  const handleClearChat = () => {
    streamAbortRef.current?.abort();
    if (sessionId && API_BASE) {
      fetch(`${API_BASE}/api/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      }).catch(() => {});
    }
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    setSessionId(null);
    setMessages([]);
    setErrorMsg(null);
    setRetryPrompt(null);
    setIsLoading(false);
    setIsWaitingToken(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  // Floating launcher pill when closed
  if (!isOpen) {
    return (
      <div
        ref={panelRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        style={
          position
            ? { left: `${position.x}px`, top: `${position.y}px` }
            : { right: '24px', bottom: '24px' }
        }
        className="fixed z-50 select-none touch-none"
      >
        <button
          type="button"
          onClick={() => {
            if (!dragRef.current.moved) {
              setIsOpen(true);
              setIsMinimized(false);
            }
          }}
          className="flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-full bg-zinc-950/90 backdrop-blur-xl border border-white/[0.12] text-zinc-200 shadow-[0_14px_40px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-white/25 hover:text-white transition-all cursor-pointer"
        >
          <GlassBubbleIcon size={22} />
          <span className="text-xs font-medium tracking-tight">
            Ask about contests
          </span>
        </button>
      </div>
    );
  }

  // Minimized floating bar
  if (isMinimized) {
    return (
      <div
        ref={panelRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        style={
          position
            ? { left: `${position.x}px`, top: `${position.y}px` }
            : { right: '24px', bottom: '24px' }
        }
        className="fixed z-50 w-72 rounded-xl bg-zinc-950/95 backdrop-blur-xl border border-white/[0.12] shadow-[0_18px_48px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.05)] select-none touch-none"
      >
        <div className="flex items-center justify-between px-4 py-2.5 cursor-grab active:cursor-grabbing">
          <div className="flex items-center gap-2.5 min-w-0">
            <GlassBubbleIcon size={18} />
            <span className="text-xs font-medium tracking-tight text-zinc-200 truncate block">
              Contest Schedule
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsMinimized(false)}
              title="Restore"
              className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              title="Close"
              className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Expanded / Maximized floating panel
  const windowStyle: React.CSSProperties = isMaximized
    ? {
        right: '24px',
        bottom: '24px',
        width: 'min(680px, calc(100vw - 32px))',
        height: 'min(760px, calc(100vh - 48px))',
      }
    : position
      ? {
          left: `${position.x}px`,
          top: `${position.y}px`,
          width: 'min(410px, calc(100vw - 24px))',
          height: '560px',
        }
      : {
          right: '24px',
          bottom: '24px',
          width: 'min(410px, calc(100vw - 24px))',
          height: '560px',
        };

  return (
    <div
      ref={panelRef}
      style={windowStyle}
      className="fixed z-50 flex flex-col rounded-2xl bg-[#09090b]/95 backdrop-blur-2xl border border-white/[0.11] shadow-[0_28px_90px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.06)] overflow-hidden font-sans text-zinc-100"
    >
      {/* Minimal Draggable Header */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={`flex items-center justify-between px-4 h-12 border-b border-white/[0.07] bg-white/[0.015] select-none touch-none ${
          isMaximized ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <GlassBubbleIcon size={20} />
          <span className="text-xs font-medium tracking-tight text-zinc-100 truncate block">
            Contest Schedule
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearChat}
              title="Reset conversation"
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsMinimized(true)}
            title="Minimize"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsMaximized((prev) => !prev)}
            title={isMaximized ? 'Restore size' : 'Expand'}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors"
          >
            {isMaximized ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            title="Close"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Editorial Thread Area */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 thin-scrollbar">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col justify-between py-1">
            <div className="space-y-1.5 pt-2">
              <h4 className="text-[15px] font-medium text-zinc-100 tracking-tight leading-snug">
                What would you like to check?
              </h4>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Live rounds, upcoming schedules, and contest recommendations.
              </p>
            </div>

            <div className="pt-6">
              <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                {EXAMPLE_QUERIES.map((query) => (
                  <button
                    key={query}
                    type="button"
                    onClick={() => sendMessage(query)}
                    className="w-full text-left py-3 px-1.5 hover:bg-white/[0.03] text-xs text-zinc-300 hover:text-white transition-colors cursor-pointer leading-relaxed"
                  >
                    {query}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="flex flex-col items-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm px-3.5 py-2.5 bg-zinc-900 border border-white/[0.09] text-xs leading-relaxed text-zinc-100 whitespace-pre-line">
                    {msg.content}
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <div className="flex items-center gap-1.5">
                      <GlassBubbleIcon size={15} />
                      <span className="font-medium text-zinc-400">ErithX</span>
                    </div>
                    {msg.timestamp && <span>{msg.timestamp}</span>}
                  </div>
                  <div className="text-[13px] leading-relaxed text-zinc-200 border-l border-white/[0.1] pl-3.5">
                    <MarkdownMessage content={msg.content} />
                  </div>
                </div>
              )
            )}

            {isWaitingToken && (
              <div className="space-y-2 border-l border-white/[0.1] pl-3.5 py-0.5">
                <span className="text-[11px] text-zinc-500">
                  Checking the schedule
                </span>
                <div className="space-y-1.5 max-w-[240px]">
                  <div className="h-1.5 w-full rounded-full bg-white/[0.06] animate-pulse" />
                  <div className="h-1.5 w-2/3 rounded-full bg-white/[0.04] animate-pulse" />
                </div>
              </div>
            )}
            {errorMsg && (
              <div className="rounded-xl px-3.5 py-2.5 bg-red-500/[0.07] border border-red-500/20 text-xs text-red-200/90 leading-relaxed flex items-center justify-between gap-3">
                <span>{errorMsg}</span>
                {retryPrompt && !isLoading && (
                  <button
                    type="button"
                    onClick={() => sendMessage(retryPrompt, true)}
                    className="shrink-0 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-medium text-zinc-100 transition-colors cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Minimal Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="px-4 py-3 border-t border-white/[0.07] bg-zinc-950/80 space-y-2"
      >
        <div className="flex items-center gap-2 rounded-xl bg-white/[0.03] border border-white/[0.09] focus-within:border-white/25 px-3 py-1.5 transition-colors">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isQuotaExhausted}
            placeholder={
              isQuotaExhausted
                ? 'Daily chat limit reached. Resets at midnight IST.'
                : 'Ask a question about upcoming contests...'
            }
            className="flex-1 bg-transparent text-xs text-zinc-100 placeholder:text-zinc-600 outline-none py-1.5 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading || isQuotaExhausted}
            className="w-7 h-7 rounded-lg flex items-center justify-center bg-zinc-100 text-zinc-950 hover:bg-white disabled:bg-white/[0.06] disabled:text-zinc-600 transition-all cursor-pointer disabled:cursor-not-allowed shrink-0"
            aria-label="Send message"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
        </div>
        {quota && (
          <div className="flex items-center justify-between px-1 text-[11px] text-zinc-500">
            <span>
              {quota.remaining > 0
                ? `${quota.remaining}/${quota.limit} chats left today`
                : 'Daily limit reached · resets at midnight IST'}
            </span>
          </div>
        )}
      </form>
    </div>
  );
}
