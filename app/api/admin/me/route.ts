import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/auth";
import { claudeEnabled } from "@/lib/claude";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, denied } = await requireTeacher();
  if (denied) return denied;
  return NextResponse.json({ email: user.email, claude: claudeEnabled() });
}
