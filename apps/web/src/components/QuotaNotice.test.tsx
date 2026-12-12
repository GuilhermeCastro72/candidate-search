import { COPY } from "@cs/shared";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QuotaNotice } from "./QuotaNotice";

describe("QuotaNotice", () => {
  it("states the AI quota message word for word", () => {
    render(<QuotaNotice />);

    expect(screen.getByRole("status")).toHaveTextContent(COPY.aiQuota);
  });
});
