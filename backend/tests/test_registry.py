from concurrent.futures import ThreadPoolExecutor
from threading import Event
from unittest.mock import patch

import pytest

from app.errors import GameError
from app.schemas import Create, SingleAction
from app.service import Registry
from app.mcts import Search


def test_ttl_waiter_capacity_and_failed_request():
    now = [0]
    registry = Registry(clock=lambda: now[0], ttl=10, capacity=1)
    game = registry.create(Create())
    session = registry.sessions[game.gameId]
    waiting, release = Event(), Event()

    class Gate:
        def __enter__(self):
            waiting.set()
            assert release.wait(5)

        def __exit__(self, *_):
            pass

    session.lock = Gate()
    with ThreadPoolExecutor() as pool:
        pending = pool.submit(registry.get, game.gameId)
        try:
            assert waiting.wait(5)
            now[0] = 10
            with pytest.raises(GameError, match="capacity"):
                registry.create(Create())
            with pytest.raises(GameError, match="expired"):
                registry.get(game.gameId)
        finally:
            release.set()
        assert pending.result() == game
    assert session.expires == 20 and session.in_flight == 0
    now[0] = 19
    with pytest.raises(GameError, match="revision"):
        registry.mutate(game.gameId, SingleAction(action="auto", expectedRevision=1))
    assert session.expires == 20 and session.in_flight == 0
    now[0] = 20
    assert registry.create(Create()).gameId != game.gameId


def test_atomic_rollback_including_rng():
    registry = Registry()
    game = registry.create(Create(preset="tactical"))
    command = SingleAction(action="step", expectedRevision=0)
    tree = registry.sessions[game.gameId].game.search
    before_rng = tree.rng.getstate()

    def broken_step(candidate):
        candidate.rng.random()
        candidate.root.visits = 77
        raise RuntimeError("failed")

    with patch.object(Search, "step", broken_step), pytest.raises(RuntimeError):
        registry.mutate(game.gameId, command)
    assert registry.get(game.gameId) == game
    assert tree.rng.getstate() == before_rng
