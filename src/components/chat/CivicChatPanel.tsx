'use client';

import React, { useMemo, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, type UIMessage } from 'ai';
import {
  AssistantRuntimeProvider,
  ComposerPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useExternalStoreRuntime,
  type AppendMessage,
  type ThreadMessageLike,
} from '@assistant-ui/react';
import { Icon } from '@/components/ui/icons';

export interface CivicChatContext {
  issueId?: string;
  billId?: string;
  title: string;
  summary?: string;
  sources?: Array<{ name: string; url: string }>;
}

function toThreadMessage(msg: UIMessage): ThreadMessageLike {
  const text = (msg.parts ?? [])
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('');

  return {
    id: msg.id,
    role: msg.role === 'user' ? 'user' : 'assistant',
    content: [{ type: 'text', text }],
  };
}

function CivicMessage() {
  return (
    <MessagePrimitive.Root
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        padding: '10px 12px',
        borderRadius: 'var(--r-sm, 9px)',
        background: 'var(--surface, #FFFFFF)',
        border: '1px solid var(--border, #E1EAEC)',
        fontSize: '0.9rem',
        lineHeight: 1.5,
        color: 'var(--ink, #082A33)',
      }}
    >
      <MessagePrimitive.Parts />
    </MessagePrimitive.Root>
  );
}

export function CivicChatPanel({ context }: { context: CivicChatContext }) {
  const [open, setOpen] = useState(false);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/chat',
        body: { context },
      }),
    [context],
  );

  const { messages, sendMessage, status, error } = useChat({ transport });
  const isRunning = status === 'submitted' || status === 'streaming';

  const runtime = useExternalStoreRuntime({
    isRunning,
    messages,
    convertMessage: toThreadMessage,
    onNew: async (message: AppendMessage) => {
      const text = message.content
        .filter((part): part is { type: 'text'; text: string } => part.type === 'text')
        .map((part) => part.text)
        .join('\n')
        .trim();
      if (!text) return;
      await sendMessage({ text });
    },
  });

  return (
    <section
      aria-label="Civic Chat"
      className="panel panel-pad"
      style={{
        marginTop: 20,
        border: '1px solid var(--border, #E1EAEC)',
        borderRadius: 'var(--r-md, 13px)',
        background: 'var(--surface, #FFFFFF)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="digest-badge"><Icon name="spark" size={16} stroke={1.8} /></span>
          <div>
            <h3 className="panel-title" style={{ margin: 0 }}>Civic Chat</h3>
            <p className="panel-sub" style={{ margin: 0 }}>
              Ask nonpartisan questions grounded in this {context.billId ? 'bill' : 'issue'} &amp; its sources
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          style={{
            padding: '7px 12px',
            borderRadius: 9,
            border: '1px solid var(--primary, #17A6C8)',
            background: open ? 'var(--surface, #FFFFFF)' : 'var(--primary-soft, #E2F3F7)',
            color: 'var(--primary-deep, #0E7C96)',
            fontWeight: 600,
            fontSize: '0.84rem',
            cursor: 'pointer',
          }}
        >
          {open ? 'Hide Chat' : 'Ask Civic Chat'}
        </button>
      </div>

      {open && (
        <div style={{ marginTop: 14 }}>
          <AssistantRuntimeProvider runtime={runtime}>
            <ThreadPrimitive.Root style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <ThreadPrimitive.Viewport
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  maxHeight: 340,
                  overflowY: 'auto',
                  padding: 10,
                  borderRadius: 'var(--r-sm, 9px)',
                  background: 'var(--bg, #F6FAFB)',
                  border: '1px solid var(--hairline, #EEF4F5)',
                }}
              >
                <ThreadPrimitive.Empty>
                  <div style={{ fontSize: '0.86rem', color: 'var(--muted, #5E7A82)' }}>
                    <p style={{ margin: '0 0 8px' }}>
                      Ask about key trade-offs, who is affected, or what the primary sources say.
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {[
                        'What are the main arguments for and against?',
                        'Who is most affected by this proposal?',
                        'What framing or bias should I watch for?',
                      ].map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => void sendMessage({ text: prompt })}
                          style={{
                            padding: '5px 9px',
                            borderRadius: 999,
                            border: '1px solid var(--border, #E1EAEC)',
                            background: 'var(--surface, #FFFFFF)',
                            color: 'var(--ink-soft, #2A4750)',
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                          }}
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                </ThreadPrimitive.Empty>

                <ThreadPrimitive.Messages
                  components={{
                    UserMessage: CivicMessage,
                    AssistantMessage: CivicMessage,
                  }}
                />
              </ThreadPrimitive.Viewport>

              {error && (
                <p role="alert" style={{ margin: 0, fontSize: '0.82rem', color: 'var(--against, #C23B22)' }}>
                  {error.message || 'Civic Chat could not respond right now.'}
                </p>
              )}

              <ComposerPrimitive.Root style={{ display: 'flex', gap: 8 }}>
                <ComposerPrimitive.Input
                  placeholder="Ask a question about this topic…"
                  aria-label="Civic Chat message"
                  style={{
                    flex: 1,
                    padding: '9px 12px',
                    borderRadius: 9,
                    border: '1px solid var(--border, #E1EAEC)',
                    fontSize: '0.88rem',
                    color: 'var(--ink, #082A33)',
                    background: 'var(--surface, #FFFFFF)',
                  }}
                />
                <ComposerPrimitive.Send
                  disabled={isRunning}
                  style={{
                    padding: '9px 14px',
                    borderRadius: 9,
                    border: 'none',
                    background: 'var(--primary-deep, #0E7C96)',
                    color: '#FFFFFF',
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    cursor: isRunning ? 'wait' : 'pointer',
                  }}
                >
                  {isRunning ? 'Sending…' : 'Send'}
                </ComposerPrimitive.Send>
              </ComposerPrimitive.Root>
            </ThreadPrimitive.Root>
          </AssistantRuntimeProvider>
        </div>
      )}
    </section>
  );
}
