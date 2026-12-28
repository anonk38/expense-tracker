import { createContext, useContext } from 'react';

/** True when the signed-in account is the administrator (the server decides; the UI only hides the entry). */
export const AdminContext = createContext<boolean>(false);
export const useIsAdmin = () => useContext(AdminContext);

/** Fired when the user taps the tab that is already open: the main scroll area glides back to the top. */
export const SCROLL_TOP_EVENT = 'et-scroll-top';
export const requestScrollTop = () => window.dispatchEvent(new Event(SCROLL_TOP_EVENT));
