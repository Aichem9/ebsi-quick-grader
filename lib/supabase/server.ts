import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

// 로그인한 교사의 세션을 쿠키에서 읽는 클라이언트.
export async function sessionClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // 서버 컴포넌트에서 호출되면 쿠키를 쓸 수 없다. middleware가 세션을 갱신한다.
          }
        },
      },
    },
  );
}
