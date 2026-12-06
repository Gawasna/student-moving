declare module '@goongmaps/goong-js/dist/goong-js.css';

declare module '@goongmaps/goong-js' {
  const goongjs: {
    accessToken: string;
    Map: new (options: Record<string, unknown>) => {
      on: (event: string, handler: (e?: unknown) => void) => void;
      off: (event: string, handler: (e?: unknown) => void) => void;
      remove: () => void;
      resize: () => void;
      flyTo: (options: { center: [number, number]; zoom?: number }) => void;
      isStyleLoaded: () => boolean;
      getSource: (id: string) => { setData: (data: unknown) => void } | undefined;
      addSource: (id: string, source: unknown) => void;
      addLayer: (layer: unknown) => void;
    };
    Marker: new (options?: { element?: HTMLElement }) => {
      setLngLat: (lngLat: [number, number]) => any;
      setPopup: (popup: unknown) => any;
      addTo: (map: unknown) => any;
      remove: () => void;
    };
    Popup: new (options?: { offset?: number }) => {
      setText: (text: string) => any;
    };
    NavigationControl: new () => unknown;
  };
  export default goongjs;
}
