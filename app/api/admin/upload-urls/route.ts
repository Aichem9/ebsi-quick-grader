import { NextResponse } from "next/server";
import { adminClient, PDF_BUCKET } from "@/lib/supabase/admin";
import { fail, requireTeacher } from "@/lib/auth";

export const dynamic = "force-dynamic";

// 브라우저가 PDF를 Supabase Storage에 직접 올리도록 업로드용 임시 링크를 만든다.
// (Vercel 함수는 요청 본문이 4.5MB로 제한되므로 PDF를 서버로 보내지 않는다.)
export async function POST(req: Request) {
  const { user, denied } = await requireTeacher();
  if (denied) return denied;
  try {
    const body = await req.json();
    const kinds = (body.kinds ?? []) as string[];
    const db = adminClient();
    const uploads: Record<string, { path: string; token: string }> = {};
    for (const kind of kinds) {
      if (!["problem", "answer", "explanation"].includes(kind)) continue;
      const path = `tmp/${user.id}/${crypto.randomUUID()}-${kind}.pdf`;
      const { data, error } = await db.storage.from(PDF_BUCKET).createSignedUploadUrl(path);
      if (error || !data) throw error ?? new Error("업로드 링크를 만들지 못했습니다.");
      uploads[kind] = { path, token: data.token };
    }
    return NextResponse.json({ uploads });
  } catch (e) {
    return fail(e);
  }
}
