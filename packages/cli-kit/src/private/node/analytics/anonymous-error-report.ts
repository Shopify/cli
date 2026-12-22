/**
 * An error that the CLI reports without anything that identifies the user, the machine or the project: the report
 * carries the error's message and details, the CLI version and the operating system, but no console output, no user,
 * no name, ID or memory of the machine, and no details of the command or the project. It's for failures of the CLI's
 * own upkeep, such as an automatic upgrade, which don't come from the command that ran, and it isn't reported at all
 * while the user turned analytics off.
 */
export class AnonymousErrorReport extends Error {
  /**
   * @param message - What failed. Like the details, it must identify neither the user nor the machine, so it doesn't
   * repeat the message of the error behind the failure, which can hold a command and its arguments or paths.
   * @param details - Values that help to act on the failure, such as the package manager. They must identify neither
   * the user nor the machine.
   */
  constructor(
    message: string,
    readonly details: {[key: string]: string} = {},
  ) {
    super(message)
  }
}
