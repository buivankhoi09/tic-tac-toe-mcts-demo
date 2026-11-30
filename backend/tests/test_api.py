import asyncio
import json

import httpx
import pytest

from app.main import create_app

pytestmark = pytest.mark.anyio


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def client():
    transport = httpx.ASGITransport(app=create_app())
    async with httpx.AsyncClient(transport=transport, base_url="http://test/api/v1/") as client:
        yield client


async def create(client, **options):
    response = await client.post("games", json=options)
    assert response.status_code == 201
    return response.json()


async def action(client, game, action, **fields):
    url = f"games/{game['gameId']}/search"
    return await client.post(url, json={"action": action, "expectedRevision": game["revision"], **fields})


def error(response, status, code):
    assert response.status_code == status
    assert response.json()["error"]["code"] == code


async def test_retry_and_auto(client):
    game = await create(client)
    url = f"games/{game['gameId']}"
    assert game["status"] == "human_turn" and game["seed"] == 42 and game["revision"] == 0
    second = await create(client)
    assert second["gameId"] != game["gameId"]
    error(await action(client, game, "step"), 409, "WRONG_TURN")
    attempts = await asyncio.gather(*(client.post(url + "/moves", json={"index": 0, "expectedRevision": 0})
                                      for _ in range(2)))
    ok, stale = sorted(attempts, key=lambda response: response.status_code)
    error(stale, 409, "STALE_REVISION")
    assert ok.json() == (await client.get(url)).json()
    ai = (await action(client, ok.json(), "auto")).json()
    assert ai["status"] == "human_turn" and ai["search"] is None
    assert ai["board"].count("O") == 1 and ai["board"][ai["lastAiMove"]] == "O"
    error(await client.post(url + "/moves", json={"index": 0, "expectedRevision": 2}), 409, "CELL_OCCUPIED")
    assert (await client.get(f"games/{second['gameId']}")).json() == second


async def test_observe_then_commit(client):
    game = await create(client, preset="tactical")
    original = game["board"]
    error(await action(client, game, "commit"), 409, "SEARCH_NOT_READY")
    for phase in ("selection", "expansion", "simulation", "backpropagation"):
        game = (await action(client, game, "step")).json()
        assert game["search"]["trace"]["phase"] == phase
        assert game["board"] == original
    assert game["search"]["recommendedMove"] == 2
    assert game["search"]["trace"]["rollout"]["moves"] == []
    game = (await action(client, game, "run", iterations=3)).json()
    game = (await action(client, game, "step")).json()
    assert game["search"]["trace"]["selectedEdges"]
    error(await action(client, game, "commit"), 409, "SEARCH_NOT_READY")
    game = (await action(client, game, "run", iterations=100)).json()
    assert game["search"]["completedIterations"] == 104
    game = (await action(client, game, "commit")).json()
    assert game["result"] == "O" and game["lastAiMove"] == 2
    assert game["turn"] is None and game["search"] is None
    url = f"games/{game['gameId']}/moves"
    error(await client.post(url, json={"index": 6, "expectedRevision": game["revision"]}), 409, "WRONG_TURN")


async def test_iteration_limit_atomicity(client):
    game = await create(client, preset="tactical")
    for budget in (500, 499):
        game = (await action(client, game, "run", iterations=budget)).json()
    game = (await action(client, game, "step")).json()
    error(await action(client, game, "run", iterations=2), 409, "ITERATION_LIMIT")
    assert (await client.get(f"games/{game['gameId']}")).json() == game
    game = (await action(client, game, "run", iterations=1)).json()
    assert game["search"]["nextPhase"] is None and game["search"]["canCommit"]
    error(await action(client, game, "step"), 409, "ITERATION_LIMIT")
    done = (await action(client, game, "auto")).json()
    assert done["lastAiMove"] == game["search"]["recommendedMove"]


@pytest.mark.parametrize("body", [{"seed": True}, {"seed": 1.0}, {"seed": "42"}, {"seed": -1},
                                  {"seed": 2**32}, {"foo": 1}, {"preset": "other"}])
async def test_invalid_create(client, body):
    error(await client.post("games", json=body), 422, "INVALID_REQUEST")


@pytest.mark.parametrize(("route", "body"), [
    ("moves", {"index": 9}), ("moves", {"index": False}), ("moves", {"index": -1}),
    ("moves", {"index": 0, "expectedRevision": -1}), ("search", {"action": "invalid"}),
    ("search", {"action": "auto", "iterations": 1}), ("search", {"action": "run"}),
    ("search", {"action": "run", "iterations": 501}), ("search", {"action": "run", "iterations": 0}),
    ("search", {"action": "run", "iterations": 1.2})])
async def test_invalid_mutation(client, route, body):
    game = await create(client)
    url = f"games/{game['gameId']}/{route}"
    error(await client.post(url, json={"expectedRevision": 0, **body}), 422, "INVALID_REQUEST")


async def test_comparison_and_cors(client):
    game = await create(client, preset="tactical")
    runs = []
    for _ in range(2):
        result = (await client.get("presets/tactical/comparison")).json()
        assert result["optimalMoves"] == [2]
        times = [point.pop("elapsedMs") for point in result["checkpoints"]]
        assert 0 <= times[0] <= times[1]
        for point, budget in zip(result["checkpoints"], (10, 500), strict=True):
            assert point["iterations"] == budget == sum(m["visits"] for m in point["moves"])
            assert [m["index"] for m in point["moves"]] == [2, 5, 6, 8]
            assert point["isOptimal"] == (point["recommendedMove"] in result["optimalMoves"])
        json.dumps(result, allow_nan=False)
        runs.append(result)
    assert runs[0] == runs[1]
    assert (await client.get(f"games/{game['gameId']}")).json() == game
    headers = {"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST",
               "Access-Control-Request-Headers": "Content-Type"}
    response = await client.options("games", headers=headers)
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == headers["Origin"]
