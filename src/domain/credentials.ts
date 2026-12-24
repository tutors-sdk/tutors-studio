/**
 * Credentials a lecturer once printed in a course's writing, put out of the copy Studio carries (STU-0602, ADR 0081):
 * AWS keys, and the password in an address such as `mongodb://user:password@host`. What reads as a placeholder already
 * (`<password>`, `YOURPASSWORD`) stays. It takes a page or a whole JSON file: a value ends at a quote or a backslash. Pure.
 */
export function withoutCredentials(text: string): string {
  return text
    .replace(/A(?:KI|SI)A[A-Z0-9]{16}/g, "YOUR_ACCESS_KEY_ID")
    .replace(/(aws_secret_access_key\s*[=:]\s*)[\w/+=]{30,}/gi, "$1YOUR_SECRET_ACCESS_KEY")
    .replace(/(aws_session_token\s*[=:]\s*)[\w/+=]{30,}/gi, "$1YOUR_SESSION_TOKEN")
    .replace(/(:\/\/[^\s:/@"'`<>()\\]{1,80}:)(?!your)[^\s/@"'`<>(){}$\\]{1,120}(?=@[\w-]+\.)/gi, "$1YOUR_PASSWORD");
}
