// Names that could be used to pretend to be staff.
const RESERVED_WORDS = ["admin", "moderator", "support", "staff", "official"];

export function checkUsername(username: string): string | null {
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
        return "Usernames are 3 to 20 characters: letters, numbers and underscores only.";
    }
    if (RESERVED_WORDS.some((word) => username.includes(word))) {
      return "That username isn't allowed. Please choose another.";
  }
    return null;
}
export function checkPassword(password: string, username: string): string | null {
    if (password.length < 12) {
      return "Passwords need at least 12 characters. A few random words works well.";
    }
    if (password.length > 128) {
      return "Passwords can be at most 128 characters.";
    }
    if (password.toLowerCase().includes(username)) {
      return "Your password can't contain your username.";
    }
    return null;
  }
  