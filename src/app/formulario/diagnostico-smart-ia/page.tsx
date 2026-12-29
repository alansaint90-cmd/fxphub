import type { Metadata } from "next";
import { SmartIaForm } from "@/components/smart-ia-form";

export const metadata: Metadata = {
  title: "Diagnóstico Smart IA | FXP Assessoria",
  description: "Descubra como a inteligência artificial pode melhorar a captação, o atendimento e as vendas da sua empresa.",
  robots: { index: false, follow: false },
};

export default function SmartIaPage() {
  return <SmartIaForm />;
}
