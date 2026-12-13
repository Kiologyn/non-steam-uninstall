local logger = require("logger")
local millennium = require("millennium")
local fs = require("fs")
local json = require("json")

-- Paths are compared in a normalized form: backslashes, no surrounding quotes,
-- no trailing slash, lowercase (ASCII only, which is enough for the checks).

local function norm(p)
  if type(p) ~= "string" then return nil end
  p = p:gsub("^%s+", ""):gsub("%s+$", "")
  p = p:gsub('^"(.*)"$', "%1")
  p = p:gsub("/", "\\")
  p = p:gsub("\\\\+", "\\")
  p = p:gsub("\\+$", "")
  if p == "" then return nil end
  return p
end

local function key(p)
  return p and p:lower() or nil
end

-- child == parent, or child lies somewhere under parent
local function is_inside(child, parent)
  return child == parent or child:sub(1, #parent + 1) == parent .. "\\"
end

local function script_dir()
  local ok, info = pcall(function() return debug.getinfo(1, "S") end)
  local src = (ok and info and info.source) or ""
  src = src:gsub("^@", "")
  return norm(src:match("^(.*)[/\\]"))
end

local function steam_path()
  local ok, p = pcall(function() return millennium.steam_path() end)
  if ok and type(p) == "string" and p ~= "" then return norm(p) end
  -- <steam>\millennium\plugins\<plugin>\backend
  local d = script_dir()
  if d then
    local s = d:match("^(.*)\\millennium\\plugins\\[^\\]+\\backend$")
    if s then return s end
  end
  return nil
end

local function library_folders(steam)
  local out = {}
  if not steam then return out end
  local f = io.open(steam .. "\\steamapps\\libraryfolders.vdf", "rb")
  if not f then return out end
  local text = f:read("*a") or ""
  f:close()
  for p in text:gmatch('"path"%s+"([^"]+)"') do
    out[#out + 1] = norm((p:gsub("\\\\", "\\")))
  end
  return out
end

-- Folders that must never be deleted, nor any folder that contains them.
local function protected_list()
  local list = {}
  local function add(p)
    p = norm(p)
    if p then list[#list + 1] = key(p) end
  end

  for _, v in ipairs({
    "SystemRoot", "windir", "ProgramFiles", "ProgramFiles(x86)", "ProgramW6432",
    "CommonProgramFiles", "CommonProgramFiles(x86)", "ProgramData", "ALLUSERSPROFILE",
    "USERPROFILE", "APPDATA", "LOCALAPPDATA", "PUBLIC", "OneDrive", "TEMP", "TMP",
  }) do
    add(os.getenv(v))
  end

  local home = norm(os.getenv("USERPROFILE"))
  if home then
    for _, sub in ipairs({
      "Desktop", "Documents", "Downloads", "Pictures", "Music", "Videos", "Saved Games",
      "OneDrive", "Favorites", "Links", "Contacts", "Searches", "3D Objects", "AppData",
    }) do
      add(home .. "\\" .. sub)
    end
  end

  local steam = steam_path()
  if steam then
    add(steam)
    add(steam .. "\\steamapps")
    add(steam .. "\\steamapps\\common")
  end
  for _, lib in ipairs(library_folders(steam)) do
    add(lib)
    add(lib .. "\\steamapps")
    add(lib .. "\\steamapps\\common")
  end
  return list, key(steam), key(norm(os.getenv("SystemRoot") or os.getenv("windir")))
end

-- Returns a reason string if the path must not be deleted, nil if it may be.
local function blocked_reason(path)
  if not path:match("^%a:\\.+") then
    return "not a full path to a folder on a drive (drive roots and network paths are not allowed)"
  end
  for seg in path:gmatch("[^\\]+") do
    if seg == "." or seg == ".." then return "the path contains '.' or '..'" end
  end

  local k = key(path)
  local list, steam, windows = protected_list()
  for _, prot in ipairs(list) do
    if is_inside(prot, k) then
      return "it is (or contains) a protected folder: " .. prot
    end
  end
  if windows and is_inside(k, windows) then
    return "it is inside the Windows folder"
  end
  if steam and is_inside(k, steam) and not k:find("\\steamapps\\common\\", 1, true) then
    return "it is inside the Steam folder"
  end
  return nil
end

local function check(raw)
  local path = norm(raw)
  if not path then
    return { ok = false, error = "The Start In field is empty." }
  end

  local reason = blocked_reason(path)
  if not reason then
    -- the real target too, in case the path goes through a link
    local ok, canon = pcall(fs.canonical, path)
    canon = ok and norm(canon) or nil
    if canon and key(canon) ~= key(path) then
      reason = blocked_reason(canon)
    end
  end

  local exists = false
  local is_dir = false
  pcall(function()
    exists = fs.exists(path) and true or false
    is_dir = exists and fs.is_directory(path) and true or false
  end)

  return {
    ok = true,
    path = path,
    exists = exists,
    is_dir = is_dir,
    blocked = reason ~= nil,
    reason = reason,
  }
end

---@ffi
---@param path string folder to check (the game's Start In)
---@return string
function inspect_folder(path)
  local r = check(path)
  return json.encode(r)
end

-- Deletes the folder permanently (no Recycle Bin).
---@ffi
---@param path string folder to delete (the game's Start In)
---@return string
function delete_folder(path)
  local r = check(path)
  if not r.ok then return json.encode(r) end
  if r.blocked then
    return json.encode({ ok = false, error = "Refused to delete " .. r.path .. ": " .. r.reason })
  end
  if not r.exists then
    return json.encode({ ok = true, path = r.path, deleted = false, missing = true })
  end
  if not r.is_dir then
    return json.encode({ ok = false, error = r.path .. " is not a folder." })
  end

  logger:info("Deleting folder: " .. r.path)
  local ok, res, err = pcall(fs.remove_all, r.path)

  local still = true
  pcall(function() still = fs.exists(r.path) and true or false end)

  if still then
    local why = (not ok and tostring(res)) or (err and tostring(err)) or "some files could not be deleted (in use or no access?)"
    logger:warn("Folder not fully deleted: " .. r.path .. " - " .. why)
    return json.encode({ ok = false, path = r.path, partial = true, error = why })
  end

  logger:info("Folder deleted: " .. r.path)
  return json.encode({ ok = true, path = r.path, deleted = true })
end

local function on_load()
  logger:info("non-steam-uninstall backend loaded")
  millennium.ready()
end

local function on_frontend_loaded()
  logger:info("non-steam-uninstall frontend loaded")
end

local function on_unload()
  logger:info("non-steam-uninstall backend unloaded")
end

return {
  on_load = on_load,
  on_frontend_loaded = on_frontend_loaded,
  on_unload = on_unload,
}
