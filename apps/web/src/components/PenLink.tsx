import type { ComponentProps } from "react";
import { Link } from "react-router";

/** An in-app link, underlined in ballpoint blue. */
export const PenLink = (props: ComponentProps<typeof Link>) => (
  <Link {...props} className="font-semibold text-pen underline hover:text-pen-deep hover:decoration-2" />
);
