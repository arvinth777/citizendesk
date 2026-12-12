import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, requestNotificationPermission, messaging } from '../lib/firebase';
import { onMessage } from 'firebase/messaging';
import { CheckCircle2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

type Toast = {
  id: string;
  title: string;
  body: string;
};

export default function NotificationListener({ user }: { user: User }) {
  const initialized = useRef(false);
  const previousStatusMap = useRef<Record<string, string>>({});
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = (title: string, body: string) => {
    const id = Math.random().toString(36).substring(7);
    setToasts((prev) => [...prev, { id, title, body }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  };

  useEffect(() => {
    // Request permission for native notifications when user logs in
    requestNotificationPermission();

    // Listen for FCM foreground messages
    let unsubscribeFCM = () => {};
    if (messaging) {
      unsubscribeFCM = onMessage(messaging, (payload) => {
        if (payload.notification?.title && payload.notification?.body) {
           addToast(payload.notification.title, payload.notification.body);
        }
      });
    }

    if (!db) {
      return () => {
        unsubscribeFCM();
      };
    }

    const q = query(collection(db, "reports"), where("reporterId", "==", user.uid));
    const unsubscribeFirestore = onSnapshot(q, (snapshot) => {
      if (!initialized.current) {
        // First load, just record current states
        snapshot.docs.forEach(doc => {
          previousStatusMap.current[doc.id] = doc.data().status;
        });
        initialized.current = true;
        return;
      }

      snapshot.docChanges().forEach((change) => {
        if (change.type === "modified") {
          const data = change.doc.data();
          const prevStatus = previousStatusMap.current[change.doc.id];
          
          if (prevStatus === 'open' && data.status === 'resolved') {
             // Status changed from open to resolved! Trigger local UI notification
             addToast('Report Resolved!', `Good news! Your report "${data.description}" has been marked as resolved.`);
          }
          
          previousStatusMap.current[change.doc.id] = data.status;
        } else if (change.type === "added") {
          previousStatusMap.current[change.doc.id] = change.doc.data().status;
        }
      });
    });

    return () => {
      unsubscribeFirestore();
      unsubscribeFCM();
    };
  }, [user]);

  return (
    <div className="fixed bottom-20 md:bottom-16 right-4 z-50 flex flex-col gap-2 max-w-[calc(100vw-2rem)]">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8, transition: { duration: 0.18 } }}
            className="signage-float p-4 w-80 max-w-full flex items-start gap-3"
          >
            <CheckCircle2 className="w-5 h-5 text-[var(--color-status-resolved)] flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <h4 className="text-sm font-bold text-[var(--color-ink)]">{toast.title}</h4>
              <p className="text-xs text-[var(--color-muted)] mt-1 leading-relaxed">{toast.body}</p>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setToasts(t => t.filter(x => x.id !== toast.id))}
              className="text-[var(--color-muted)] hover:text-[var(--color-ink)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
