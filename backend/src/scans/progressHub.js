/**
 * Fan-out of Server-Sent Events for one running scan.
 * subscribe writes the current snapshot and later progress, completed, or failed events.
 * A subscriber is removed when the response closes or the scan is discarded.
 * The idle timeout closes a stream that nobody is reading.
 * @returns {object} publish, subscribe, and close.
 * Payloads use the scan summary and include paths only when the scan has finished.
 */
import { toProgress } from "./scanModel.js";

const TIMEOUT_MS = 300_000;

export function createProgressHub() {
  const subscribers = new Map();

  function remove(scanId, res) {
    const group = subscribers.get(scanId);
    if (!group) {
      return;
    }
    group.delete(res);
    if (group.size === 0) {
      subscribers.delete(scanId);
    }
  }

  function write(res, scan, includePaths) {
    if (res.writableEnded) {
      return false;
    }
    const name = scan.status === "COMPLETED" ? "completed" : scan.status === "FAILED" ? "failed" : "progress";
    res.write(`event: ${name}\ndata: ${JSON.stringify(toProgress(scan, includePaths))}\n\n`);
    return true;
  }

  return {
    subscribe(res, scan) {
      res.status(200);
      res.set({
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      res.flushHeaders?.();
      if (!write(res, scan, true)) {
        return;
      }
      if (scan.status !== "RUNNING") {
        res.end();
        return;
      }
      const group = subscribers.get(scan._id) ?? new Set();
      group.add(res);
      subscribers.set(scan._id, group);
      const timer = setTimeout(() => {
        remove(scan._id, res);
        if (!res.writableEnded) {
          res.end();
        }
      }, TIMEOUT_MS);
      res.on("close", () => {
        clearTimeout(timer);
        remove(scan._id, res);
      });
    },

    publish(scan, includePaths) {
      const group = subscribers.get(scan._id);
      if (!group) {
        return;
      }
      const terminal = scan.status !== "RUNNING";
      for (const res of [...group]) {
        if (!write(res, scan, includePaths)) {
          group.delete(res);
          continue;
        }
        if (terminal) {
          res.end();
          group.delete(res);
        }
      }
      if (terminal || group.size === 0) {
        subscribers.delete(scan._id);
      }
    },

    close(scanId) {
      const group = subscribers.get(scanId);
      subscribers.delete(scanId);
      if (!group) {
        return;
      }
      for (const res of group) {
        if (!res.writableEnded) {
          res.end();
        }
      }
    },
  };
}
