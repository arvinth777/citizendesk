import React, { useEffect, useState } from "react";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
import { Send, MessageSquare, Clock } from "lucide-react";
import { db, isFirebaseConfigured } from "../lib/firebase";

interface ReportActivityLogProps {
  reportId: string;
  user: any;
  isDemoReport?: boolean;
}

interface ActivityEntry {
  id: string;
  kind: "comment" | "activity";
  text: string;
  actorName: string;
  createdAtSec: number;
}

export function ReportActivityLog({
  reportId,
  user,
  isDemoReport = false,
}: ReportActivityLogProps) {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [localEntries, setLocalEntries] = useState<ActivityEntry[]>([]);
  const [commentText, setCommentText] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setLocalEntries([]);
    if (!isFirebaseConfigured || !db || isDemoReport) {
      setEntries([]);
      return;
    }

    let commentsList: ActivityEntry[] = [];
    let actsList: ActivityEntry[] = [];

    const mergeAndSet = () => {
      const merged = [...commentsList, ...actsList].sort(
        (a, b) => b.createdAtSec - a.createdAtSec
      );
      setEntries(merged);
    };

    const unsubComments = onSnapshot(
      query(
        collection(db, "reports", reportId, "comments"),
        orderBy("createdAt", "desc")
      ),
      (snap) => {
        commentsList = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: `c-${d.id}`,
            kind: "comment",
            text: data.text,
            actorName: data.authorName || "Citizen",
            createdAtSec: data.createdAt?.seconds || Date.now() / 1000,
          };
        });
        mergeAndSet();
      },
      () => {}
    );

    const unsubActs = onSnapshot(
      query(
        collection(db, "reports", reportId, "activities"),
        orderBy("createdAt", "desc")
      ),
      (snap) => {
        actsList = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: `a-${d.id}`,
            kind: "activity",
            text: data.message,
            actorName: data.actorName || "System",
            createdAtSec: data.createdAt?.seconds || Date.now() / 1000,
          };
        });
        mergeAndSet();
      },
      () => {}
    );

    return () => {
      unsubComments();
      unsubActs();
    };
  }, [reportId, isDemoReport]);

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    setSending(true);

    try {
      if (
        !isFirebaseConfigured ||
        !db ||
        isDemoReport ||
        !user?.uid ||
        user.uid === "demo-citizen-admin"
      ) {
        setLocalEntries((prev) => [
          {
            id: `local-${Date.now()}`,
            kind: "comment",
            text: trimmed,
            actorName: user?.displayName || "Citizen",
            createdAtSec: Math.floor(Date.now() / 1000),
          },
          ...prev,
        ]);
      } else {
        const cid = `cmt-${Date.now()}`;
        await setDoc(doc(db, "reports", reportId, "comments", cid), {
          text: trimmed,
          authorId: user.uid,
          authorName: user.displayName || "Citizen",
          createdAt: serverTimestamp(),
        });
      }
      setCommentText("");
    } catch (err) {
      console.warn("[ReportActivityLog] Comment error:", err);
    } finally {
      setSending(false);
    }
  };

  const allEntries = [...localEntries, ...entries];

  return (
    <div className="space-y-3 pt-4 border-t editorial-rule">
      <div className="flex items-center justify-between">
        <h4 className="font-mono text-[10px] uppercase tracking-wider text-stone-500 dark:text-stone-400 font-semibold flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5" />
          Field Notes &amp; Audit Trail
        </h4>
        <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
          {allEntries.length} entries
        </span>
      </div>

      <form onSubmit={handleAddComment} className="flex gap-2">
        <input
          type="text"
          value={commentText}
          onChange={(e) => setCommentText(e.target.value)}
          placeholder="Add an on-site update..."
          className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-900/12 dark:border-white/12 text-xs text-[#111315] dark:text-[#f4f2ec] placeholder:text-stone-400 focus:outline-none focus:border-[#d94126]"
        />
        <button
          type="submit"
          disabled={sending || !commentText.trim()}
          aria-label="Post field note"
          className="px-3 py-2 rounded-lg bg-[#111315] hover:bg-[#d94126] dark:bg-[#f4f2ec] dark:text-[#111315] dark:hover:bg-[#d94126] dark:hover:text-white text-white disabled:opacity-45 transition-colors cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>

      {allEntries.length === 0 ? (
        <p className="text-xs text-stone-500 dark:text-stone-400 py-1">
          No community notes logged yet.
        </p>
      ) : (
        <ul className="space-y-2 max-h-48 overflow-y-auto pr-1">
          {allEntries.map((item) => (
            <li
              key={item.id}
              className="p-2.5 rounded-lg bg-stone-900/[0.03] dark:bg-white/[0.04] border editorial-rule text-xs"
            >
              <div className="flex items-center justify-between gap-2 mb-1 font-mono text-[10px] text-stone-500 dark:text-stone-400">
                <span className="font-semibold text-[#111315] dark:text-[#f4f2ec]">
                  {item.actorName}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-2.5 h-2.5" />
                  {new Date(item.createdAtSec * 1000).toLocaleDateString()}
                </span>
              </div>
              <p className="text-stone-700 dark:text-stone-300 leading-relaxed">
                {item.text}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
