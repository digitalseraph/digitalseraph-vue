export const DEPTHS = ["30 seconds", "3 minutes", "All of it"] as const;

/** How much the visitor wants to read: an index of DEPTHS. It stays when the visitor comes back to the home page. */
export const useDepth = () => useState("portfolio-depth", () => 1);
