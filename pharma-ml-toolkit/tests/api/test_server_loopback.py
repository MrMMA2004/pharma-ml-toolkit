"""The local API server must never bind beyond IPv4 loopback."""

from __future__ import annotations

import pytest

from pharmaml.api.server import bind_loopback_socket


def test_server_binds_an_os_assigned_port_on_ipv4_loopback() -> None:
    sock = bind_loopback_socket("127.0.0.1", 0)
    try:
        host, port = sock.getsockname()
        assert host == "127.0.0.1"
        assert isinstance(port, int) and port > 0
    finally:
        sock.close()


@pytest.mark.parametrize(
    "host",
    [
        "0.0.0.0",
        "192.168.1.10",
        "8.8.8.8",
        "::1",
        "localhost",
        "tauri.localhost",
    ],
)
def test_server_refuses_non_numeric_or_non_ipv4_loopback_binds(host: str) -> None:
    with pytest.raises(ValueError, match="loopback"):
        bind_loopback_socket(host, 0)
