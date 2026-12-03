/** Wraps every /child page: nothing shows until Supabase says which child is playing. */
import ActiveChildProvider from "./ActiveChildProvider";
import CalibrationGate from "@/components/CalibrationGate";

export default function ChildLayout({ children }: { children: React.ReactNode }) {
  return (
    <ActiveChildProvider>
      <CalibrationGate/>
      {children}
    </ActiveChildProvider>
  )
}
