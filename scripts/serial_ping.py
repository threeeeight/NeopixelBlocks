#!/usr/bin/env python3
"""Probe NeopixelCommander over USB serial (115200, newline-delimited JSON)."""

from __future__ import annotations

import argparse
import json
import os
import select
import sys
import time
from pathlib import Path

try:
    import serial
    from serial.tools import list_ports
except ImportError:
    sys.exit("Install pyserial first:  python3 -m pip install pyserial")

BAUD = 115_200
PING = b'{"cmd":"ping"}\n'
DEFAULT_PATH = "/dev/cu.usbmodem1101"


def log(message: str) -> None:
    print(message, flush=True)


def list_serial_ports() -> list:
    ports = list(list_ports.comports())
    if not ports:
        log("No serial ports found.")
        return ports
    log("Serial ports:")
    for port in ports:
        extra = f" — {port.product}" if port.product else ""
        log(f"  {port.device}{extra}")
    return ports


def pick_port(preferred: str | None) -> str:
    ports = list_serial_ports()
    if preferred:
        return preferred
    for port in ports:
        name = f"{port.device} {port.product or ''}".lower()
        if "usbmodem" in name or "usb jtag" in name or "usbserial" in name:
            return port.device
    if ports:
        return ports[0].device
    sys.exit("No serial port to open. Plug in the ESP32 and try again.")


def open_port(path: str) -> serial.Serial:
    port = serial.Serial()
    port.port = path
    port.baudrate = BAUD
    port.timeout = 0
    port.write_timeout = 0
    port.rtscts = False
    port.dsrdtr = False
    port.xonxoff = False
    port.open()
    port.dtr = True
    port.rts = False
    return port


def open_after_usb_reset(path: str, prime: bool) -> serial.Serial:
    if prime and "usbmodem" in path.lower():
        log(f"Prime-open {path} so the ESP32-S3 can reset over USB")
        try:
            probe = open_port(path)
            probe.close()
        except OSError as error:
            log(f"  prime open failed: {error}")
        deadline = time.monotonic() + 6
        last_error: OSError | None = None
        while time.monotonic() < deadline:
            time.sleep(0.25)
            if not Path(path).exists():
                log(f"  waiting for {path} to reappear")
                continue
            try:
                port = open_port(path)
                log(f"Reopened {path} after USB reset")
                return port
            except OSError as error:
                last_error = error
                log(f"  reopen failed: {error}")
        raise last_error or OSError(f"Could not reopen {path}")

    log(f"Opening {path} at {BAUD}")
    return open_port(path)


def wait_fd(fd: int, *, read: bool, timeout: float) -> bool:
    readers, writers, _ = select.select([fd] if read else [], [] if read else [fd], [fd], timeout)
    return bool(readers or writers)


def write_bytes(port: serial.Serial, data: bytes) -> None:
    fd = port.fileno()
    sent = 0
    deadline = time.monotonic() + 2
    while sent < len(data):
        remaining = deadline - time.monotonic()
        if remaining <= 0 or not wait_fd(fd, read=False, timeout=max(remaining, 0.01)):
            raise TimeoutError("serial write timed out")
        sent += os.write(fd, data[sent:])


def read_available(port: serial.Serial, timeout: float = 0.2) -> str:
    fd = port.fileno()
    if not wait_fd(fd, read=True, timeout=timeout):
        return ""
    try:
        chunk = os.read(fd, 1024)
    except BlockingIOError:
        return ""
    return chunk.decode("utf-8", errors="replace")


def ping_until_pong(port: serial.Serial, attempts: int, gap: float) -> bool:
    leftover = ""
    for attempt in range(1, attempts + 1):
        log(f"TX {PING.decode().rstrip()} ({attempt}/{attempts})")
        try:
            write_bytes(port, PING)
        except (OSError, TimeoutError) as error:
            log(f"  write failed: {error}")
            return False
        deadline = time.monotonic() + gap
        while time.monotonic() < deadline:
            leftover += read_available(port, timeout=min(0.25, deadline - time.monotonic()))
            while "\n" in leftover:
                line, leftover = leftover.split("\n", 1)
                line = line.strip()
                if not line:
                    continue
                log(f"RX {line}")
                try:
                    payload = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if payload.get("status") == "ok":
                    log(f"ping ok on attempt {attempt}: {payload}")
                    return True
        if leftover.strip():
            log(f"RX (no newline yet): {leftover!r}")
        else:
            log("  no RX")
    return False


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", nargs="?", help="Serial device path")
    parser.add_argument("--attempts", type=int, default=12, help="Ping retries (2s apart)")
    parser.add_argument("--reset", action="store_true", help="Prime-open to force an ESP32 USB reset")
    args = parser.parse_args()

    path = pick_port(args.path or (DEFAULT_PATH if Path(DEFAULT_PATH).exists() else None))
    log(f"Using {path}")

    try:
        port = open_after_usb_reset(path, prime=args.reset)
    except OSError as error:
        log(f"Could not open {path}: {error}")
        log("Close Arduino Serial Monitor / the NeopixelBlocks app if they are using the port.")
        return 1

    try:
        log("Listening for boot text, then pinging")
        leftover = ""
        boot_deadline = time.monotonic() + 2
        while time.monotonic() < boot_deadline:
            leftover += read_available(port, timeout=0.2)
        if leftover.strip():
            log(f"boot RX:\n{leftover.rstrip()}")
        else:
            log("No boot text in the first 2s")

        if ping_until_pong(port, attempts=args.attempts, gap=2.0):
            log('TX {"cmd":"getStripConfig"}')
            write_bytes(port, b'{"cmd":"getStripConfig"}\n')
            deadline = time.monotonic() + 5
            reply = ""
            while time.monotonic() < deadline:
                reply += read_available(port, timeout=0.25)
                if "\n" in reply:
                    break
            for line in reply.splitlines():
                line = line.strip()
                if line:
                    log(f"RX {line}")
            return 0

        log(
            "No pong. Firmware may still be booting, Serial may not be this USB port, "
            "or another app holds it."
        )
        return 2
    finally:
        port.close()


if __name__ == "__main__":
    raise SystemExit(main())
