import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { App } from "../App";
import { createTestQueryClient } from "./queryClient";

const LocationProbe = () => <output data-testid="location">{useLocation().pathname}</output>;

/** Render the whole app at `path`, with a probe showing where routing ends up. */
export const renderApp = (path: string) =>
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );

export const currentPath = () => screen.getByTestId("location").textContent;
