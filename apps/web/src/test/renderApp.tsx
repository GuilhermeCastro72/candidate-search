import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { App } from "../App";
import { createTestQueryClient } from "./queryClient";

const LocationProbe = () => <output data-testid="location">{useLocation().pathname}</output>;

/** Render the whole app at `path`, with a probe showing where routing ends up. */
export const renderApp = (path: string) => {
  const queryClient = createTestQueryClient();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <App />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, queryClient };
};

export const currentPath = () => screen.getByTestId("location").textContent;
