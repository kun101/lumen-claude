// Records an analytics event. The Pulse SDK loads asynchronously (see index.html); until it is
// ready, events go to its documented queue and are sent as soon as it loads.
export function track(name, props) {
  if (window.pulse && window.pulse.track) {
    window.pulse.track(name, props);
  } else {
    window.pulseQueue = window.pulseQueue || [];
    window.pulseQueue.push([name, props]);
  }
}
