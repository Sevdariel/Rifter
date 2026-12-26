import { describe, expect, it, vi } from "vitest";

import { configureApp } from "./app.configure";

function setup(nodeEnv: "production" | "development") {
  const app = {
    disable: vi.fn(),
    enableCors: vi.fn(),
    get: vi.fn(() => ({})),
    set: vi.fn(),
    use: vi.fn(),
  };
  const config = {
    get: (key: string) => (key === "NODE_ENV" ? nodeEnv : ["http://localhost:4200"]),
  };
  configureApp(app as never, config as never);
  return app;
}

describe("configureApp", () => {
  it("trusts only private and link-local proxy hops in the production container topology", () => {
    const app = setup("production");

    expect(app.set).toHaveBeenCalledWith("trust proxy", ["loopback", "linklocal", "uniquelocal"]);
  });

  it("does not trust proxy headers in local development", () => {
    const app = setup("development");

    expect(app.set).not.toHaveBeenCalledWith("trust proxy", expect.anything());
  });
});
