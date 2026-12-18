import request from "supertest";
import { describe, it, expect, afterEach } from "@jest/globals";

jest.mock("dotenv/config", () => ({}));
jest.mock("../src/config/mongodb.js", () => ({
  connectDb: jest.fn(),
}));

describe("CORS configuration", () => {
  const originalClientUrl = process.env.CLIENT_URL;
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.CLIENT_URL = originalClientUrl;
    process.env.NODE_ENV = originalNodeEnv;
    jest.resetModules();
  });

  it("allows the production storefront by default and rejects other origins", async () => {
    delete process.env.CLIENT_URL;
    process.env.NODE_ENV = "production";
    const app = (await import("../src/app.js")).default;

    const allowed = await request(app)
      .options("/api/v1/products")
      .set("Origin", "https://rupaka.fauki.com")
      .set("Access-Control-Request-Method", "GET");
    expect(allowed.headers["access-control-allow-origin"]).toBe("https://rupaka.fauki.com");
    expect(allowed.headers["access-control-allow-credentials"]).toBe("true");

    const rejected = await request(app)
      .options("/api/v1/products")
      .set("Origin", "https://example.com")
      .set("Access-Control-Request-Method", "GET");
    expect(rejected.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("trims configured origins without adding other origins", async () => {
    process.env.CLIENT_URL = "http://localhost:5173, https://rupaka.fauki.com ";
    const app = (await import("../src/app.js")).default;

    const response = await request(app)
      .options("/api/v1/products")
      .set("Origin", "https://rupaka.fauki.com")
      .set("Access-Control-Request-Method", "GET");
    expect(response.headers["access-control-allow-origin"]).toBe("https://rupaka.fauki.com");
  });
});
