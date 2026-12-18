/**
 * "I worked here" and the "Also here" row. Not part of launch: on in local development, and
 * anywhere else only for someone who sets localStorage myworld.flag.connections = "1".
 */
export const CONNECTIONS: boolean = (() => {
  if (import.meta.env.DEV) return true;
  try {
    return localStorage.getItem("myworld.flag.connections") === "1";
  } catch {
    return false;
  }
})();
