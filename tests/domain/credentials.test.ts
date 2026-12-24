import { describe, expect, it } from "vitest";
import { withoutCredentials } from "../../src/domain/credentials.ts";

describe("withoutCredentials (STU-0602)", () => {
  it.each([
    [`mongodb+srv://ada:${"ab".repeat(4)}@cluster0.abc.mongodb.net/play`, "mongodb+srv://ada:YOUR_PASSWORD@cluster0.abc.mongodb.net/play"],
    ['{"a":"x\\nASIAQ7Q7Q7Q7Q7Q7Q7Q7\\naws_session_token=' + "ab/+".repeat(10) + '\\n"}', '{"a":"x\\nYOUR_ACCESS_KEY_ID\\naws_session_token=YOUR_SESSION_TOKEN\\n"}'],
  ])("puts a placeholder in %s", (text, expected) => expect(withoutCredentials(text)).toBe(expected));

  it.each([
    "mongodb://127.0.0.1:27017/play",
    "mongodb+srv://ada:<password>@cluster0.abc.mongodb.net",
    "postgres://ada:${PASSWORD}@db.example.com",
    "mongodb+srv://ada:YOURPASSWORD@cluster0.abc.mongodb.net",
    "aws_secret_access_key=<your key>",
    "https://example.com:8080/a and mail ada@example.com",
    "https://medium.com/@ada/a-post",
  ])("leaves %s", (text) => expect(withoutCredentials(text)).toBe(text));
});
