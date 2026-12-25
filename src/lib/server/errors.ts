import { NextResponse } from "next/server";

const MESSAGES = {
  key_not_set: "The Sarvam key is not configured on the server",
  timeout: "The AI service took too long",
  upstream_error: "The AI service failed",
  quota: "Today's AI limit for this team is used up",
  bad_audio: "Audio missing, too large or too long",
  bad_request: "Some details are missing or not valid",
  rate_limited: "Too many requests. Please wait a minute",
  invalid_output: "The model returned invalid output",
  unauthorized: "Please sign in",
  forbidden: "You do not have access to this",
  not_found: "Not found",
  bad_login: "Wrong phone number or PIN",
  locked: "Too many wrong PINs. Try again in 15 minutes",
  phone_taken: "This phone number is already registered",
  ward_taken: "This ward already exists",
  server_error: "Something went wrong on the server",
} as const;
export type ApiErrorCode = keyof typeof MESSAGES;

const STATUS: Partial<Record<ApiErrorCode, number>> = {
  key_not_set: 503,
  timeout: 504,
  upstream_error: 502,
  invalid_output: 502,
  quota: 429,
  rate_limited: 429,
  unauthorized: 401,
  bad_login: 401,
  forbidden: 403,
  not_found: 404,
  locked: 423,
  phone_taken: 409,
  ward_taken: 409,
  server_error: 500,
};

export class HttpError extends Error {
  constructor(
    public code: ApiErrorCode,
    public headers?: Record<string, string>,
  ) {
    super(code);
  }
  get status() {
    return STATUS[this.code] ?? 400;
  }
}

export class UpstreamError extends HttpError {
  constructor(code: "timeout" | "upstream_error" | "invalid_output") {
    super(code);
  }
}

export function errorResponse(e: HttpError) {
  return NextResponse.json(
    { error: e.code, message: MESSAGES[e.code] },
    { status: e.status, headers: { "cache-control": "no-store", ...e.headers } },
  );
}
