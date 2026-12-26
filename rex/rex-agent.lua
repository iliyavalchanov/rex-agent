local home    = os.getenv("HOME")
local agent   = home .. "/.local/bin/rex-agent"
local go_file = home .. "/.cache/rex-agent/go.json"
local log_file = home .. "/.cache/rex-agent/log-asked"

local function jump(target)
  local _, err = rex.call("session.focus_block", { session_id = target.session_id, block_id = target.block_id })
  if err ~= nil then error(err, 0) end
  rex.client.queue("session.select", { session_id = target.session_id, window_id = target.window_id })
end

rex.action{
  name     = "rex_agent_pick",
  title    = "Rex Agent: Go to Agent…",
  category = "Rex Agent",
  keywords = "claude codex sessions list control center agents jump",
  args     = { dry = "boolean?" },
  run      = function(ctx, args)
    local r, err = rex.exec({ agent, "--json" }, { timeout = 20 })
    if r == nil or not r.ok then
      error("rex-agent failed: " .. (err or (r and r.stderr) or "unknown"), 0)
    end
    local data = rex.json.decode(r.stdout) or {}
    local icons = { ["needs you"] = "person", error = "tag", done = "star", working = "gear", idle = "clock" }
    local items, targets = {}, {}
    for _, s in ipairs(data.sessions or {}) do
      if s.rex then
        local where = "tab " .. s.rex.tab
        if s.rex.tab_label ~= "" then where = where .. " " .. s.rex.tab_label end
        if s.rex.position ~= "" and s.rex.position ~= "full" then where = where .. " · " .. s.rex.position end
        local sub = (s.agent or "claude") .. " · " .. s.name .. " · " .. where
        if #s.subtasks > 0 then sub = sub .. " · " .. #s.subtasks .. " sub-tasks" end
        if type(s.ship) == "table" and (s.state == "done" or s.state == "idle") then sub = sub .. " · 🚢 to ship" end
        if s.merged == true then sub = sub .. " · merged" end
        if s.clear == true then sub = sub .. " · ✅ nothing left" end
        if type(s.goal) == "string" then sub = sub .. " · ◎ goal" end
        if s.rex.block_id == ctx.block_id then sub = sub .. " · you are here" end
        items[#items + 1] = {
          id       = s.rex.block_id,
          title    = (s.topic ~= "" and s.topic) or s.name,
          subtitle = sub,
          detail   = s.state .. " " .. s.age,
          icon     = icons[s.state],
        }
        targets[s.rex.block_id] = s.rex
      end
    end
    if args.dry then return items end

    local id = rex.ui.pick{
      title       = "Agents",
      placeholder = "Filter agents",
      items       = items,
    }
    if id == nil then return end
    jump(targets[id])
  end,
}

rex.action{
  name     = "rex_agent_go",
  title    = "Rex Agent: Go to Chosen Agent",
  category = "Rex Agent",
  run      = function()
    local f = io.open(go_file, "r")
    if not f then return end
    local target = rex.json.decode(f:read("*a"))
    f:close()
    if not target or not target.session_id or not target.block_id then return end
    jump(target)
  end,
}

rex.action{
  name     = "rex_agent_list",
  title    = "Rex Agent: Open List",
  category = "Rex Agent",
  keywords = "claude codex sessions agents control center links list dock",
  run      = function()
    local r, err = rex.exec({ agent, "dock" }, { timeout = 30 })
    if r == nil or not r.ok then
      error("rex-agent dock failed: " .. (err or (r and r.stderr) or "unknown"), 0)
    end
  end,
}

rex.action{
  name     = "rex_agent_ask",
  title    = "Rex Agent: Orchestrate",
  category = "Rex Agent",
  keywords = "claude codex sessions agents ask tell orchestrate orchestrator",
  run      = function(ctx)
    local r, err = rex.exec({ agent, "ask", "--focus", ctx.block_id }, { timeout = 30 })
    if r == nil or not r.ok then
      error("rex-agent ask failed: " .. (err or (r and r.stderr) or "unknown"), 0)
    end
  end,
}

rex.action{
  name     = "rex_agent_new",
  title    = "Rex Agent: New Agent",
  category = "Rex Agent",
  keywords = "claude codex sessions agents new start tab",
  run      = function(ctx)
    local r, err = rex.exec({ agent, "start", "--here", ctx.block_id }, { timeout = 30 })
    if r == nil or not r.ok then
      error("rex-agent start failed: " .. (err or (r and r.stderr) or "unknown"), 0)
    end
  end,
}

local back = {}

-- The list of this tab, and the tab. A tab without a list gets one.
local function list_of(ctx, before)
  local function locate()
    local view, err = rex.call("session.view", { session_id = ctx.session_id })
    if view == nil then error(err, 0) end
    for _, w in ipairs(view.windows or {}) do
      local list, here = nil, false
      for _, layer in ipairs(w.layers or {}) do
        for _, b in ipairs(layer.blocks or {}) do
          if b.label == "rex-agent" or b.label == "Sessions" then list = b.block_id end
          if b.block_id == ctx.block_id then here = true end
        end
      end
      if here then return w.window_id, list end
    end
  end

  local window_id, list = locate()
  local new = window_id ~= nil and list == nil
  if new then
    if before then before() end
    local r, err = rex.exec({ agent, "dock", "--tab", ctx.block_id }, { timeout = 30 })
    if r == nil or not r.ok then
      error("rex-agent dock failed: " .. (err or (r and r.stderr) or "unknown"), 0)
    end
    window_id, list = locate()
  end
  return window_id, list, new
end

local function focus(ctx, block_id)
  local _, err = rex.call("session.focus_block", { session_id = ctx.session_id, block_id = block_id })
  if err ~= nil then error(err, 0) end
end

-- The list of this tab takes the keys, and the same key goes back to the pane that had them.
rex.action{
  name     = "rex_agent_focus",
  title    = "Rex Agent: Focus List",
  category = "Rex Agent",
  keywords = "claude codex sessions agents list pane focus back",
  run      = function(ctx)
    local window_id, list = list_of(ctx)
    if window_id == nil then return end
    local target = list
    if list ~= nil and list == ctx.block_id then target = back[window_id] end
    if target == nil then return end
    if target == list then back[window_id] = ctx.block_id end
    focus(ctx, target)
  end,
}

-- The list of this tab shows the activity log, and the same key goes back. The list knows these words as no text of the user.
local logs = {}
rex.action{
  name     = "rex_agent_log",
  title    = "Rex Agent: Activity Log",
  category = "Rex Agent",
  keywords = "claude codex sessions agents activity log progress goals",
  run      = function(ctx)
    local window_id, list, new = list_of(ctx, function()
      -- A new list looks for this file when it starts, because it cannot take a paste yet.
      local f = io.open(log_file, "w")
      if f then f:close() end
    end)
    if list == nil then return end
    local shut = list == ctx.block_id and logs[window_id]
    logs[window_id] = not shut
    if not new then
      local _, err = rex.call("block.event", { session_id = ctx.session_id, block_id = list,
        event = { type = "paste", payload = { text = shut and "rex-agent:shut-log" or "rex-agent:open-log" } } })
      if err ~= nil then error(err, 0) end
    end
    if shut then
      if back[window_id] ~= nil then focus(ctx, back[window_id]) end
    elseif list ~= ctx.block_id then
      back[window_id] = ctx.block_id
      focus(ctx, list)
    end
  end,
}

local key = rawget(_G, "REX_AGENT_KEY")
if key == nil then key = rawget(_G, "CLAUDE_SESSIONS_KEY") end
if key == nil then key = "cmd+j" end
if key then rex.bind(key, "rex_agent_pick") end

local input_key = rawget(_G, "REX_AGENT_INPUT_KEY")
if input_key == nil then input_key = rawget(_G, "REX_AGENT_CHAT_KEY") end
if input_key == nil and key ~= "cmd+shift+j" then input_key = "cmd+shift+j" end
if input_key then rex.bind(input_key, "rex_agent_ask") end

local new_key = rawget(_G, "REX_AGENT_NEW_KEY")
if new_key == nil and key ~= "cmd+shift+a" and input_key ~= "cmd+shift+a" then new_key = "cmd+shift+a" end
if new_key then rex.bind(new_key, "rex_agent_new") end

local focus_key = rawget(_G, "REX_AGENT_FOCUS_KEY")
if focus_key == nil and "cmd+r" ~= key and "cmd+r" ~= input_key and "cmd+r" ~= new_key then focus_key = "cmd+r" end
if focus_key then rex.bind(focus_key, "rex_agent_focus") end

local log_key = rawget(_G, "REX_AGENT_LOG_KEY")
if log_key == nil and "cmd+shift+l" ~= key and "cmd+shift+l" ~= input_key and "cmd+shift+l" ~= new_key and "cmd+shift+l" ~= focus_key then log_key = "cmd+shift+l" end
if log_key then rex.bind(log_key, "rex_agent_log") end

-- After a restart, Rex starts a program again only when its rule lists every option that the program had. The rule for
-- Claude Code does not list this one. The file holds the rules of the agent, such as those of the orchestrator, and
-- the user can give a file of their own to an agent. So the agent comes back with it, as with --append-system-prompt.
-- Rex does not start Codex again yet, because Codex does not tell Rex how.
if rawget(_G, "REX_AGENT_RESUME") ~= false then
  rex.set("resume.trust.claude.flags.--append-system-prompt-file", { "keep", values = 1 })

  -- The list does not tell Rex how to start it again, so Rex finds it by its command line.
  rex.set("resume.trust.rex-agent", {
    command = { { "Python", "python3" }, home .. "/.local/share/rex-agent/bin/rex-agent", "ui", "--docked" },
    run     = { agent, "ui", "--docked" },
    detect  = true,
  })
end
