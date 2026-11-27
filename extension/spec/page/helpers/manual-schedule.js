export function createManualSchedule() {
  const waiting = [];
  const schedule = (work) => waiting.push(work);

  schedule.countWaiting = () => waiting.length;

  schedule.runWaiting = () => waiting.splice(0).forEach((work) => work());

  schedule.settle = async () => {
    for (;;) {
      await new Promise((resolve) => setImmediate(resolve));
      if (waiting.length === 0) return;
      schedule.runWaiting();
    }
  };

  return schedule;
}
