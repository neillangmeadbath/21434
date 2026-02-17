import { NextRequest, NextResponse } from "next/server";

const DEFAULT_USER = "tuxera";
const DEFAULT_PASSWORD = "tuxera";

function unauthorizedResponse() {
  return new NextResponse("Authentication required", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="ISO21434 App"'
    }
  });
}

export function middleware(request: NextRequest) {
  const user = process.env.APP_BASIC_USER || DEFAULT_USER;
  const password = process.env.APP_BASIC_PASSWORD || DEFAULT_PASSWORD;
  const authHeader = request.headers.get("authorization");

  if (!authHeader || !authHeader.startsWith("Basic ")) {
    return unauthorizedResponse();
  }

  const base64Credentials = authHeader.split(" ")[1] || "";
  const decoded = Buffer.from(base64Credentials, "base64").toString("utf-8");
  const separatorIndex = decoded.indexOf(":");

  if (separatorIndex === -1) {
    return unauthorizedResponse();
  }

  const requestUser = decoded.slice(0, separatorIndex);
  const requestPassword = decoded.slice(separatorIndex + 1);

  if (requestUser !== user || requestPassword !== password) {
    return unauthorizedResponse();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"]
};
