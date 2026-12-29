//! Deterministic replay for the monitoring template. Replace Feed for a real source.
use serde::Deserialize;

#[derive(Clone, Copy, Default, PartialEq, Eq)]
pub enum Scenario {
    #[default]
    Normal,
    Partial,
    Empty,
    Expired,
    Failed,
}
impl Scenario {
    pub fn locked(self) -> bool {
        matches!(self, Self::Expired | Self::Failed)
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::Normal => "模拟数据",
            Self::Partial => "部分缺测",
            Self::Empty => "无数据",
            Self::Expired => "数据过期",
            Self::Failed => "加载失败",
        }
    }
}
#[derive(Deserialize, Clone, Copy, Default, Debug)]
pub struct Counts {
    pub desktop: u64,
    pub web: u64,
    pub completed: u64,
    pub failed: u64,
    pub elapsed: u64,
}
impl Counts {
    pub fn count(self) -> u64 {
        self.desktop + self.web
    }
    pub fn pending(self) -> u64 {
        self.count() - self.completed - self.failed
    }
    pub fn average(self) -> Option<f64> {
        (self.count() > 0).then(|| (self.elapsed as f64 / self.count() as f64).round())
    }
    fn add(&mut self, other: Self) {
        self.desktop += other.desktop;
        self.web += other.web;
        self.completed += other.completed;
        self.failed += other.failed;
        self.elapsed += other.elapsed;
    }
}
#[derive(Deserialize)]
struct Sample {
    id: String,
    #[serde(flatten)]
    measurement: Counts,
}
#[derive(Deserialize)]
struct Frame {
    minute: usize,
    samples: Vec<Sample>,
}
#[derive(Deserialize)]
pub struct Service {
    pub id: String,
    pub label: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Feed {
    pub services: Vec<Service>,
    pub zone: String,
    pub seconds_per_minute: u64,
    frames: Vec<Frame>,
}
impl Default for Feed {
    fn default() -> Self {
        serde_json::from_str(include_str!("../../../examples/fixtures/monitoring.json"))
            .expect("monitoring samples")
    }
}
pub struct Row {
    pub minute: usize,
    pub value: Option<Counts>,
}
pub struct Summary {
    pub total: Counts,
    pub rows: Vec<Row>,
    pub services: Vec<Counts>,
    pub gaps: usize,
}
impl Summary {
    pub fn empty(&self) -> bool {
        self.gaps == self.rows.len()
    }
}
impl Feed {
    pub fn latest(&self) -> usize {
        self.frames
            .iter()
            .map(|f| f.minute)
            .max()
            .unwrap_or_default()
    }
    pub fn summarize(&self, (start, end): (usize, usize), mode: Scenario) -> Summary {
        let first = self
            .frames
            .iter()
            .map(|f| f.minute)
            .min()
            .unwrap_or_default();
        let cycle = self.latest() - first + 1;
        let mut report = Summary {
            total: Counts::default(),
            rows: vec![],
            services: vec![Counts::default(); self.services.len()],
            gaps: 0,
        };
        for minute in (start..=end).rev() {
            let missing = minute < first
                || mode == Scenario::Empty
                || (mode == Scenario::Partial && minute == start + (end - start) / 2);
            let frame = (!missing)
                .then(|| first + (minute - first) % cycle)
                .and_then(|t| self.frames.iter().find(|f| f.minute == t))
                .filter(|f| {
                    self.services
                        .iter()
                        .all(|s| f.samples.iter().any(|r| r.id == s.id))
                });
            // Commit all services together, never report a partial minute as a successful one.
            let value = frame.map(|f| {
                let mut value = Counts::default();
                for (i, service) in self.services.iter().enumerate() {
                    let row = f.samples.iter().find(|r| r.id == service.id).unwrap();
                    report.services[i].add(row.measurement);
                    value.add(row.measurement);
                }
                report.total.add(value);
                value
            });
            if value.is_none() {
                report.gaps += 1
            }
            report.rows.push(Row { minute, value })
        }
        report
    }
}
