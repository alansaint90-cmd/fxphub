import { NextResponse } from "next/server";

// Legacy public intake retired. Historical business records remain preserved.
function retired() {
  return NextResponse.json({
    ok: false,
    error: "form_retired",
    message: "Este formulário foi substituído pelo Diagnóstico Smart IA.",
    formUrl: "/formulario/diagnostico-smart-ia",
  }, { status: 410 });
}

export async function GET() { return retired(); }
export async function POST() { return retired(); }