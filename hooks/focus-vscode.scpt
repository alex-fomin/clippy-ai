-- Bring the editor or terminal forward. activate launches an app, so only
-- call it when System Events already sees the process.
on activateIfRunning(processName, appName)
	try
		tell application "System Events"
			if (exists (processes where name is processName)) then
				tell application appName to activate
				return true
			end if
		end tell
	end try
	return false
end activateIfRunning

if activateIfRunning("Claude", "Claude") then return
if activateIfRunning("Cursor", "Cursor") then return
if activateIfRunning("Code", "Visual Studio Code") then return
if activateIfRunning("Ghostty", "Ghostty") then return
if activateIfRunning("Warp", "Warp") then return
if activateIfRunning("Terminal", "Terminal") then return
if activateIfRunning("iTerm2", "iTerm") then return
