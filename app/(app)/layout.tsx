// Every app page sits in AppFrame (the rail, or no rail before a plan is loaded) over the fixed Backdrop
// canvas, and can show toasts.
import { Suspense } from "react";
import { Backdrop } from "@/components/background/Backdrop";
import { AppFrame } from "@/components/app/AppFrame";
import { AskNotices } from "@/components/app/AskNotices";
import { DailyExport } from "@/components/app/DailyExport";
import { ImageStore } from "@/components/app/ImageStore";
import { KeepStorage } from "@/components/app/KeepStorage";
import { LaunchProvider } from "@/components/app/Launch";
import { MissedNotices } from "@/components/app/MissedNotices";
import { MissingMusicModal } from "@/components/app/MissingMusicModal";
import { Nudges } from "@/components/app/Nudges";
import { RoutineReminder } from "@/components/app/RoutineReminder";
import { StorageGate } from "@/components/app/StorageGate";
import { ToastProvider } from "@/components/ui";
import { TestWatch } from "@/lib/global";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Backdrop>
      <Suspense fallback={null}>
        <TestWatch />
      </Suspense>
      <ToastProvider>
        <LaunchProvider>
          <ImageStore>
            <StorageGate>
              <AppFrame>{children}</AppFrame>
              <DailyExport />
              <KeepStorage />
              <RoutineReminder />
              <Nudges />
              <MissedNotices />
              <MissingMusicModal />
              <AskNotices />
            </StorageGate>
          </ImageStore>
        </LaunchProvider>
      </ToastProvider>
    </Backdrop>
  );
}
