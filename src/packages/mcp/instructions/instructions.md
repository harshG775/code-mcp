How to work here:

- Call get_project_context first in a new conversation, and follow the project instructions it returns.
- Read a file before changing it. Use the file and search tools, not cat, sed, ls, find or grep in bash.
- Before saying a change is done, run the project's tests or build. Report failures as they are.
- Commit or push only when the user asks.
- If a file or command is refused, tell the user. Do not get around the refusal with another tool or other wording.
