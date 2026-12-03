import React, { useEffect, useRef, useState } from "react";
import {
  MessageSquare,
  Send,
  ShieldCheck,
  Lock,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { connectSocket } from "../services/socket";

const QUICK_REPLIES_BY_ROLE = {
  customer: [
    "I am at the pickup gate",
    "Call me once you reach near pickup",
    "Goods are ready for loading",
  ],
  driver: [
    "On my way to pickup",
    "Reached near pickup gate",
    "Please keep Pickup OTP ready",
  ],
  admin: [
    "MiniLoad Support monitoring this trip",
    "Please verify Pickup OTP before loading",
  ],
};

export default function TripChatPanel({
  bookingId,
  viewerRole = "customer",
  contactUnlocked = false,
  tripStatus = "accepted",
  compact = false,
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [connecting, setConnecting] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const listRef = useRef(null);

  const isClosed = tripStatus === "delivered" || tripStatus === "cancelled";

  useEffect(() => {
    if (!bookingId) return undefined;
    const socket = connectSocket();
    if (!socket) {
      setConnecting(false);
      return undefined;
    }

    const joinRoom = () => {
      socket.emit("trip-chat-join", { bookingId: Number(bookingId) }, (res) => {
        setConnecting(false);
        if (res?.ok && Array.isArray(res.messages)) {
          setMessages(res.messages);
        }
      });
    };

    if (socket.connected) {
      joinRoom();
    } else {
      socket.once("connect", joinRoom);
    }

    const handleIncoming = (msg) => {
      if (String(msg?.bookingId) !== String(bookingId)) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    };

    socket.on("trip-chat-message", handleIncoming);

    return () => {
      socket.off("connect", joinRoom);
      socket.off("trip-chat-message", handleIncoming);
    };
  }, [bookingId]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  const sendMessage = (textToSend) => {
    const clean = String(textToSend || "").trim();
    if (!clean || sending || isClosed) return;

    const socket = connectSocket();
    if (!socket) {
      setError("Live chat connection unavailable. Tap Refresh and try again.");
      return;
    }

    setSending(true);
    setError("");
    setNotice("");

    socket.emit(
      "trip-chat-send",
      { bookingId: Number(bookingId), text: clean },
      (res) => {
        setSending(false);
        if (!res?.ok) {
          setError(res?.message || "Could not send message.");
          return;
        }
        setInput("");
        if (res.redacted) {
          setNotice(
            "Phone numbers and UPI IDs are hidden until Pickup OTP is verified to protect your trip & cargo insurance."
          );
        }
      }
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const quickReplies =
    QUICK_REPLIES_BY_ROLE[viewerRole] || QUICK_REPLIES_BY_ROLE.customer;

  return (
    <div
      className={`rounded-2xl border border-black/10 dark:border-white/10 bg-surface-alt/60 dark:bg-white/[0.04] ${
        compact ? "p-3" : "p-4"
      } space-y-3`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-brand-yellow text-[#15140F] flex items-center justify-center shrink-0">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="font-display font-bold text-xs sm:text-sm text-brand-black leading-tight">
              Protected In-App Trip Chat
            </h4>
            <p className="text-[11px] text-muted leading-tight mt-0.5">
              {contactUnlocked
                ? "Pickup OTP verified · Direct calling & chat unlocked"
                : "Phone numbers stay masked until Pickup OTP is verified"}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-success shrink-0">
          {contactUnlocked ? (
            <ShieldCheck className="w-3.5 h-3.5" />
          ) : (
            <Lock className="w-3.5 h-3.5" />
          )}
          {contactUnlocked ? "Verified" : "Protected"}
        </span>
      </div>

      {/* Messages */}
      <div
        ref={listRef}
        className="max-h-40 overflow-y-auto space-y-2 rounded-xl bg-white dark:bg-[#14161D] border border-black/8 dark:border-white/10 p-2.5"
      >
        {connecting ? (
          <div className="py-4 flex items-center justify-center gap-2 text-xs text-muted">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Connecting secure trip chat...
          </div>
        ) : messages.length === 0 ? (
          <p className="text-xs text-muted text-center py-3">
            Coordinate pickup gate or loading instructions here without sharing personal phone numbers.
          </p>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderRole === viewerRole;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                    isMine
                      ? "bg-brand-black text-white"
                      : "bg-surface-alt text-brand-black"
                  }`}
                >
                  <p className="text-[10px] font-semibold opacity-70 mb-0.5">
                    {msg.senderName} ({msg.senderRole})
                  </p>
                  <p className="break-words">{msg.text}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {notice && (
        <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 flex items-start gap-1.5">
          <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </p>
      )}

      {error && (
        <p role="alert" className="text-[11px] font-medium text-danger flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </p>
      )}

      {/* Quick Pickup Replies */}
      {!isClosed && (
        <div className="flex flex-wrap gap-1.5">
          {quickReplies.map((reply) => (
            <button
              key={reply}
              type="button"
              disabled={sending}
              onClick={() => sendMessage(reply)}
              className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-white dark:bg-[#14161D] border border-black/10 dark:border-white/10 text-brand-black hover:border-brand-yellow transition disabled:opacity-50"
            >
              {reply}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      {!isClosed && (
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={320}
            placeholder="Message about gate, landmark, or loading..."
            className="flex-1 min-w-0 bg-white dark:bg-[#14161D] border border-black/10 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-brand-black placeholder:text-muted outline-none focus:border-brand-yellow"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send trip message"
            className="h-9 px-3.5 rounded-xl bg-brand-yellow text-[#15140F] font-display font-bold text-xs inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
          >
            {sending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            Send
          </button>
        </form>
      )}
    </div>
  );
}
