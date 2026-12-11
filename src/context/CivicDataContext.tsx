import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import {
  db,
  isFirebaseConfigured,
  handleFirestoreError,
  OperationType,
} from "../lib/firebase";
import { CivicReport, DispatchPlan } from "../types/civic";
import {
  SHOWCASE_REPORTS,
  SHOWCASE_DISPATCH_PLAN,
} from "../data/showcaseData";

interface CivicDataContextValue {
  reports: CivicReport[];
  dispatchPlans: DispatchPlan[];
  loadingReports: boolean;
  usingShowcaseFallback: boolean;
  addReport: (report: Omit<CivicReport, "id" | "createdAt"> & { id?: string }) => Promise<string>;
  corroborateReport: (reportId: string, actorName?: string, actorId?: string) => Promise<void>;
  updateReportStatus: (
    reportId: string,
    updates: Partial<CivicReport>,
    actorName?: string,
    actorId?: string
  ) => Promise<void>;
  removeReport: (reportId: string) => Promise<void>;
  saveDispatchPlan: (plan: Omit<DispatchPlan, "id" | "createdAt">) => Promise<string>;
  seedShowcaseToFirestore: () => Promise<number>;
}

const CivicDataContext = createContext<CivicDataContextValue | null>(null);

export function CivicDataProvider({
  isDemoMode,
  userId,
  children,
}: {
  isDemoMode: boolean;
  userId?: string;
  children: React.ReactNode;
}) {
  const [firestoreReports, setFirestoreReports] = useState<CivicReport[]>([]);
  const [demoReports, setDemoReports] = useState<CivicReport[]>(SHOWCASE_REPORTS);
  const [firestorePlans, setFirestorePlans] = useState<DispatchPlan[]>([]);
  const [demoPlans, setDemoPlans] = useState<DispatchPlan[]>([SHOWCASE_DISPATCH_PLAN]);
  const [loadingReports, setLoadingReports] = useState(true);

  useEffect(() => {
    if (!isFirebaseConfigured || !db) {
      setLoadingReports(false);
      return;
    }

    const qReports = query(
      collection(db, "reports"),
      orderBy("createdAt", "desc")
    );
    const unsubReports = onSnapshot(
      qReports,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CivicReport, "id">),
        }));
        setFirestoreReports(items);
        setLoadingReports(false);
      },
      (err) => {
        console.warn("[CivicData] Firestore reports listener warning:", err.message);
        setLoadingReports(false);
      }
    );

    const qPlans = query(
      collection(db, "dispatch_plans"),
      orderBy("createdAt", "desc")
    );
    const unsubPlans = onSnapshot(
      qPlans,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DispatchPlan, "id">),
        }));
        setFirestorePlans(items);
      },
      (err) => {
        console.warn("[CivicData] Dispatch plans listener warning:", err.message);
      }
    );

    return () => {
      unsubReports();
      unsubPlans();
    };
  }, []);

  const useDemoStore = isDemoMode || !isFirebaseConfigured || !db;
  const usingShowcaseFallback =
    useDemoStore || (!loadingReports && firestoreReports.length === 0);

  const reports = useDemoStore
    ? demoReports
    : firestoreReports.length > 0
    ? firestoreReports
    : demoReports;

  const dispatchPlans = useDemoStore
    ? demoPlans
    : firestorePlans.length > 0
    ? firestorePlans
    : demoPlans;

  const addReport = useCallback(
    async (
      reportInput: Omit<CivicReport, "id" | "createdAt"> & { id?: string }
    ): Promise<string> => {
      const id =
        reportInput.id ||
        `cd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      if (useDemoStore) {
        const newRep: CivicReport = {
          ...reportInput,
          id,
          createdAt: {
            seconds: Math.floor(Date.now() / 1000),
            nanoseconds: 0,
            toDate: () => new Date(),
          },
        };
        setDemoReports((prev) => [newRep, ...prev]);
        return id;
      }

      try {
        const docRef = doc(db, "reports", id);
        const payload = {
          id,
          description: reportInput.description,
          category: reportInput.category,
          severity: reportInput.severity,
          status: reportInput.status || "open",
          lat: reportInput.lat,
          lng: reportInput.lng,
          address: reportInput.address || "",
          photoUrl: reportInput.photoUrl || "",
          mediaType: reportInput.mediaType || (reportInput.photoUrl ? "image" : "none"),
          reporterId: reportInput.reporterId,
          reporterName: reportInput.reporterName,
          priorityScore: reportInput.priorityScore,
          escalationSummary: reportInput.escalationSummary || "",
          corroborationCount: reportInput.corroborationCount ?? 0,
          municipalityInfo: reportInput.municipalityInfo ?? null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(docRef, payload);

        // Append initial activity entry
        const actId = `act-${Date.now()}`;
        await setDoc(doc(db, "reports", id, "activities", actId), {
          type: "created",
          message: `Filed ${reportInput.category.replace("_", " ")} report with severity ${reportInput.severity}/5.`,
          actorId: reportInput.reporterId,
          actorName: reportInput.reporterName,
          createdAt: serverTimestamp(),
        });

        return id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `reports/${id}`);
      }
    },
    [useDemoStore]
  );

  const corroborateReport = useCallback(
    async (reportId: string, actorName = "Citizen", actorId?: string) => {
      const target = reports.find((r) => r.id === reportId);
      if (!target || target.status === "resolved") return;

      const nextCount = (target.corroborationCount || 0) + 1;
      const nextPriority = Math.min(200, (target.priorityScore || 50) + 4);

      if (useDemoStore || firestoreReports.length === 0) {
        setDemoReports((prev) =>
          prev.map((r) =>
            r.id === reportId
              ? {
                  ...r,
                  corroborationCount: nextCount,
                  priorityScore: nextPriority,
                }
              : r
          )
        );
        return;
      }

      try {
        await updateDoc(doc(db, "reports", reportId), {
          corroborationCount: nextCount,
          priorityScore: nextPriority,
          updatedAt: serverTimestamp(),
        });
        if (actorId) {
          const actId = `act-${Date.now()}`;
          await setDoc(doc(db, "reports", reportId, "activities", actId), {
            type: "corroborated",
            message: `${actorName} confirmed this civic issue on site.`,
            actorId,
            actorName,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
      }
    },
    [reports, useDemoStore, firestoreReports.length]
  );

  const updateReportStatus = useCallback(
    async (
      reportId: string,
      updates: Partial<CivicReport>,
      actorName = "Citizen",
      actorId?: string
    ) => {
      if (useDemoStore || firestoreReports.length === 0) {
        setDemoReports((prev) =>
          prev.map((r) =>
            r.id === reportId
              ? {
                  ...r,
                  ...updates,
                  resolvedAt:
                    updates.status === "resolved"
                      ? {
                          seconds: Math.floor(Date.now() / 1000),
                          toDate: () => new Date(),
                        }
                      : r.resolvedAt,
                }
              : r
          )
        );
        return;
      }

      try {
        const cleanUpdates: Record<string, any> = {
          updatedAt: serverTimestamp(),
        };
        if (updates.status !== undefined) cleanUpdates.status = updates.status;
        if (updates.description !== undefined)
          cleanUpdates.description = updates.description;
        if (updates.resolutionPhotoUrl !== undefined)
          cleanUpdates.resolutionPhotoUrl = updates.resolutionPhotoUrl;
        if (updates.resolutionMediaType !== undefined)
          cleanUpdates.resolutionMediaType = updates.resolutionMediaType;
        if (updates.status === "resolved")
          cleanUpdates.resolvedAt = serverTimestamp();

        await updateDoc(doc(db, "reports", reportId), cleanUpdates);

        if (actorId && updates.status) {
          const actId = `act-${Date.now()}`;
          await setDoc(doc(db, "reports", reportId, "activities", actId), {
            type: updates.status === "resolved" ? "resolved" : "status_changed",
            message: `Status updated to ${updates.status.replace("_", " ")} by ${actorName}.`,
            actorId,
            actorName,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
      }
    },
    [useDemoStore, firestoreReports.length]
  );

  const removeReport = useCallback(
    async (reportId: string) => {
      if (useDemoStore || firestoreReports.length === 0) {
        setDemoReports((prev) => prev.filter((r) => r.id !== reportId));
        return;
      }
      try {
        await deleteDoc(doc(db, "reports", reportId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `reports/${reportId}`);
      }
    },
    [useDemoStore, firestoreReports.length]
  );

  const saveDispatchPlan = useCallback(
    async (planInput: Omit<DispatchPlan, "id" | "createdAt">): Promise<string> => {
      const id = `plan-${Date.now()}`;
      if (useDemoStore) {
        const newPlan: DispatchPlan = {
          ...planInput,
          id,
          createdAt: {
            seconds: Math.floor(Date.now() / 1000),
            toDate: () => new Date(),
          },
        };
        setDemoPlans((prev) => [newPlan, ...prev]);
        return id;
      }

      try {
        await setDoc(doc(db, "dispatch_plans", id), {
          planTitle: planInput.planTitle,
          status: planInput.status || "active",
          crews: planInput.crews,
          createdBy: planInput.createdBy || userId || "admin",
          createdAt: serverTimestamp(),
        });
        return id;
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `dispatch_plans/${id}`
        );
      }
    },
    [useDemoStore, userId]
  );

  const seedShowcaseToFirestore = useCallback(async (): Promise<number> => {
    if (useDemoStore) {
      setDemoReports(SHOWCASE_REPORTS);
      setDemoPlans([SHOWCASE_DISPATCH_PLAN]);
      return SHOWCASE_REPORTS.length;
    }

    let count = 0;
    for (const rep of SHOWCASE_REPORTS) {
      try {
        await setDoc(doc(db, "reports", rep.id), {
          id: rep.id,
          description: rep.description,
          category: rep.category,
          severity: rep.severity,
          status: rep.status,
          lat: rep.lat,
          lng: rep.lng,
          address: rep.address,
          photoUrl: rep.photoUrl,
          mediaType: rep.mediaType || "image",
          resolutionPhotoUrl: rep.resolutionPhotoUrl || "",
          resolutionMediaType: rep.resolutionMediaType || "none",
          reporterId: userId || rep.reporterId,
          reporterName: rep.reporterName,
          priorityScore: rep.priorityScore,
          escalationSummary: rep.escalationSummary,
          corroborationCount: rep.corroborationCount,
          municipalityInfo: rep.municipalityInfo || null,
          createdAt: Timestamp.fromMillis(
            (rep.createdAt?.seconds || Math.floor(Date.now() / 1000)) * 1000
          ),
          updatedAt: serverTimestamp(),
        });
        count++;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `reports/${rep.id}`);
      }
    }
    return count;
  }, [useDemoStore, userId]);

  return (
    <CivicDataContext.Provider
      value={{
        reports,
        dispatchPlans,
        loadingReports,
        usingShowcaseFallback,
        addReport,
        corroborateReport,
        updateReportStatus,
        removeReport,
        saveDispatchPlan,
        seedShowcaseToFirestore,
      }}
    >
      {children}
    </CivicDataContext.Provider>
  );
}

export function useCivicData() {
  const ctx = useContext(CivicDataContext);
  if (!ctx) {
    throw new Error("useCivicData must be used inside CivicDataProvider");
  }
  return ctx;
}
