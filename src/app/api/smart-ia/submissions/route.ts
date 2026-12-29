import { smartIaHandlers } from "@/lib/smart-ia/http";
import { smartIaStore } from "@/lib/smart-ia/repository";

export const runtime = "nodejs";
export async function POST(request: Request) {
  return smartIaHandlers(smartIaStore, process.env).submit(request);
}
