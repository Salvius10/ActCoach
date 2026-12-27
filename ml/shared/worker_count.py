import os

WORKER_COUNT = max(1, (os.cpu_count() or 2) // 2)
