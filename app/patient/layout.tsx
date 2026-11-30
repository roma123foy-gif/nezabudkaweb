import { AuthGuard } from "@/components/AuthGuard";
import { Header } from "@/components/Header";
import { ScrollTop } from "@/components/ScrollTop";
import { BottomNav } from "@/components/patient/BottomNav";
import { ReminderEngine } from "@/components/patient/ReminderEngine";
import { SosModal } from "@/components/patient/SosModal";

export default function PatientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard role="patient">
      <div className="min-h-screen pb-44 text-[20px]">
        <ScrollTop />
        <Header home="/patient" />
        <main className="px-5 pt-3">{children}</main>
        <BottomNav />
        <SosModal />
        <ReminderEngine />
      </div>
    </AuthGuard>
  );
}
