import {
  AutosaveQueue,
  HistoryService,
  LiveChannel,
  NoteRepository,
} from "../data";
import { TransferService } from "../features/transfer";

export const liveChannel = new LiveChannel();
export const noteRepository = new NoteRepository({ liveEvents: liveChannel });
export const historyService = new HistoryService({ liveEvents: liveChannel });
export const autosaveQueue = new AutosaveQueue((input) =>
  noteRepository.save(input),
);
export const transferService = new TransferService(noteRepository, {
  appVersion: "0.1.0",
});
