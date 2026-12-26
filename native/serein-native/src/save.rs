//! A UI-independent write queue. The host owns both storage and scheduling.
//! Time is a monotonic duration since the host started.
use std::time::Duration;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SaveState {
    Clean,
    Editing,
    Saving,
    Saved,
    Failed,
}

#[derive(Debug)]
pub struct Write<T> {
    pub id: u64,
    pub value: T,
}

pub struct Autosave<T> {
    draft: T,
    revision: u64,
    confirmed: u64,
    in_flight: Option<u64>,
    due: Duration,
    failed: bool,
}
impl<T: Clone + PartialEq> Autosave<T> {
    pub fn new(value: T) -> Self {
        Self {
            draft: value,
            revision: 0,
            confirmed: 0,
            in_flight: None,
            due: Duration::ZERO,
            failed: false,
        }
    }
    pub fn draft(&self) -> &T {
        &self.draft
    }
    pub fn state(&self) -> SaveState {
        if self.failed {
            SaveState::Failed
        } else if self.in_flight.is_some() {
            SaveState::Saving
        } else if self.revision != self.confirmed {
            SaveState::Editing
        } else if self.revision == 0 {
            SaveState::Clean
        } else {
            SaveState::Saved
        }
    }
    pub fn edit(&mut self, value: T, now: Duration) {
        if self.draft != value {
            self.revision += 1;
            self.draft = value;
            self.due = now.saturating_add(Duration::from_millis(500));
        }
    }
    /// Flush now on an intentional close. A failed write still needs an explicit retry.
    pub fn flush(&mut self) {
        self.due = Duration::ZERO;
    }
    pub fn retry(&mut self) {
        if self.failed {
            self.failed = false;
            self.revision += 1;
            self.flush();
        }
    }
    pub fn wake_after(&self, now: Duration) -> Option<Duration> {
        (self.state() == SaveState::Editing).then(|| self.due.saturating_sub(now))
    }
    pub fn next(&mut self, now: Duration) -> Option<Write<T>> {
        if self.state() != SaveState::Editing || now < self.due {
            return None;
        }
        self.in_flight = Some(self.revision);
        Some(Write {
            id: self.revision,
            value: self.draft.clone(),
        })
    }
    pub fn finish(&mut self, id: u64, result: Result<(), ()>) {
        if self.in_flight != Some(id) {
            return;
        }
        self.in_flight = None;
        self.failed = result.is_err();
        if result.is_ok() {
            self.confirmed = id;
        }
    }
}
