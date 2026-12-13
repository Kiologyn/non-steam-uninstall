"""Backend tests on LuaJIT (lupa) with Millennium's modules and the file system replaced by fakes.
Nothing on disk is deleted: fs.remove_all only marks a fake folder as gone.

Run: python tests/lua_test.py
"""

import os
import tempfile
import unittest

from lupa.luajit21 import LuaRuntime  # Millennium runs LuaJIT

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKEND = os.path.join(ROOT, "backend").replace("\\", "/")

FAKES = r"""
local steam, env = ...
local fakes = { dirs = {}, removed = {}, stuck = {} }
local function key(p) return (p:gsub("/", "\\"):lower()) end

package.preload["logger"] = function()
    return { info = function() end, warn = function() end, error = function() end }
end
package.preload["millennium"] = function()
    return { steam_path = function() return steam end, ready = function() end }
end
package.preload["json"] = function()
    -- tests read the table itself
    return { encode = function(t) return t end }
end
package.preload["fs"] = function()
    return {
        exists = function(p) return fakes.dirs[key(p)] == true end,
        is_directory = function(p) return fakes.dirs[key(p)] == true end,
        canonical = function(p) return p end,
        remove_all = function(p)
            table.insert(fakes.removed, p)
            if not fakes.stuck[key(p)] then fakes.dirs[key(p)] = nil end
            return 1
        end,
    }
end
os.getenv = function(name) return env[name] end
return fakes
"""


class Backend(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        steam = os.path.join(cls.tmp.name, "Steam")
        os.makedirs(os.path.join(steam, "steamapps"))
        with open(os.path.join(steam, "steamapps", "libraryfolders.vdf"), "w") as f:
            f.write('"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"D:\\\\SteamLibrary"\n\t}\n}\n')
        cls.steam = steam

    def setUp(self):
        self.lua = LuaRuntime(unpack_returned_tuples=True)
        env = self.lua.table_from({
            "SystemRoot": "C:\\Windows",
            "ProgramFiles": "C:\\Program Files",
            "ProgramFiles(x86)": "C:\\Program Files (x86)",
            "ProgramData": "C:\\ProgramData",
            "USERPROFILE": "C:\\Users\\me",
            "APPDATA": "C:\\Users\\me\\AppData\\Roaming",
            "LOCALAPPDATA": "C:\\Users\\me\\AppData\\Local",
            "TEMP": "C:\\Users\\me\\AppData\\Local\\Temp",
        })
        self.fakes = self.lua.execute(FAKES, self.steam, env)
        self.lua.execute(f'package.path = "{BACKEND}/?.lua;" .. package.path')
        self.lua.execute('require("main")')
        self.g = self.lua.globals()

    def add_dir(self, p, stuck=False):
        k = p.replace("/", "\\").lower()
        self.fakes.dirs[k] = True
        if stuck:
            self.fakes.stuck[k] = True

    def inspect(self, p):
        return self.g.inspect_folder(p)

    def removed(self):
        return list(self.fakes.removed.values())

    def test_protected_folders_are_blocked(self):
        for p in [
            "C:\\", "C:", "C:\\Windows", "C:\\Windows\\System32\\drivers",
            "C:\\Program Files", "C:\\Program Files (x86)", "C:\\ProgramData",
            "C:\\Users", "C:\\Users\\me", "C:\\Users\\me\\Downloads", "C:\\Users\\me\\Desktop",
            "C:\\Users\\me\\AppData", "C:\\Users\\me\\AppData\\Local",
            self.steam, self.steam + "\\steamapps", self.steam + "\\steamapps\\common", self.steam + "\\config",
            "D:\\SteamLibrary", "D:\\SteamLibrary\\steamapps\\common",
            "Games\\X", "\\\\server\\share\\games", "C:\\Games\\..\\Windows",
        ]:
            with self.subTest(path=p):
                self.assertTrue(self.inspect(p).blocked, p)

    def test_game_folders_are_allowed(self):
        for p in [
            "C:\\Program Files\\Some Game",
            "C:\\Users\\me\\Downloads\\Some Game",
            self.steam + "\\steamapps\\common\\Some Game",
            "D:\\SteamLibrary\\steamapps\\common\\Some Game",
            "D:\\Games\\X",
        ]:
            with self.subTest(path=p):
                r = self.inspect(p)
                self.assertFalse(r.blocked, f"{p}: {r.reason}")

    def test_start_in_is_normalized(self):
        r = self.inspect('"D:\\Games\\X\\"')
        self.assertEqual(r.path, "D:\\Games\\X")
        self.assertFalse(r.blocked)

    def test_empty_start_in(self):
        self.assertFalse(self.inspect("").ok)

    def test_delete_refuses_blocked_folder(self):
        self.add_dir("C:\\Program Files")
        r = self.g.delete_folder("C:\\Program Files")
        self.assertFalse(r.ok)
        self.assertEqual(self.removed(), [])

    def test_delete_missing_folder(self):
        r = self.g.delete_folder("D:\\Games\\Gone")
        self.assertTrue(r.ok)
        self.assertTrue(r.missing)
        self.assertEqual(self.removed(), [])

    def test_delete_folder(self):
        self.add_dir("D:\\Games\\X")
        r = self.g.delete_folder('"D:\\Games\\X\\"')
        self.assertTrue(r.ok)
        self.assertTrue(r.deleted)
        self.assertEqual(self.removed(), ["D:\\Games\\X"])

    def test_delete_reports_leftovers(self):
        self.add_dir("D:\\Games\\Busy", stuck=True)
        r = self.g.delete_folder("D:\\Games\\Busy")
        self.assertFalse(r.ok)
        self.assertTrue(r.partial)


if __name__ == "__main__":
    unittest.main()
