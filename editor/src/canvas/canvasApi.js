// A tiny registry so store actions can talk to the canvas iframe without importing React components.
export const canvasApi = { current: null };
export const withCanvas = (fn, fallback) => (canvasApi.current ? fn(canvasApi.current) : fallback);
