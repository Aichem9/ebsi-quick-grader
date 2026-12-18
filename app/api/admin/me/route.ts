import { NextResponse } from "next/server";
import { currentTeacher } from "@/lib/auth";
import { claudeEnabled } from "@/lib/claude";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, teacher } = await currentTeacher();
  if (!user) return NextResponse.json({ error: "교사 로그인이 필요합니다." }, { status: 401 });
  return NextResponse.json({
    email: user.email,
    name: teacher?.name ?? "",
    status: teacher?.status ?? "none",
    isAdmin: Boolean(teacher?.is_admin && teacher.status === "approved"),
    claude: claudeEnabled(),
  });
}
