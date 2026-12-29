use serde::Deserialize;
use serein_charts::{Cursor, Series, Summary, Trend};
use serein_native::{Appearance, egui::Ui};

#[derive(Deserialize)]
struct Requests {
    times: Vec<String>,
    process: Vec<Option<f64>>,
    sync: Vec<Option<f64>>,
    goal: f64,
}
pub struct Trends {
    data: Requests,
    cursor: Cursor,
}
impl Default for Trends {
    fn default() -> Self {
        Self {
            data: serde_json::from_str(include_str!("../../../examples/fixtures/requests.json"))
                .expect("request samples"),
            cursor: Cursor::default(),
        }
    }
}
impl Trends {
    pub fn show(&mut self, ui: &mut Ui, a: Appearance) {
        let data = &self.data;
        let series = [
            Series {
                id: "process",
                label: "处理",
                values: &data.process,
            },
            Series {
                id: "sync",
                label: "同步",
                values: &data.sync,
            },
        ];
        let unit = "次/分";
        Trend {
            title: "请求趋势",
            times: &data.times,
            series,
            unit,
            precision: 0,
        }
        .show_with_summary(
            ui,
            a,
            &mut self.cursor,
            Summary {
                labels: ["处理请求", "同步请求", "目标达成率"],
                comparison: "较上分钟",
                goal: data.goal,
            },
        );
    }
}
