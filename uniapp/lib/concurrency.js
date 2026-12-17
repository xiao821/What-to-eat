// Pull the next item as soon as a worker finishes, even when another is slow.
export async function forEachConcurrent(items, limit, task, isActive = () => true) {
  let next = 0;
  async function worker() {
    while (isActive() && next < items.length) {
      const index = next++;
      await task(items[index], index);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker()),
  );
}
