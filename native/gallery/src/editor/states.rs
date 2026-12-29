use super::*;
use egui::{RichText, vec2};
use kit::Status;
#[derive(Default)]
pub(super) struct Preview {
    status: Status,
    retry_at: Option<f64>,
    progress: u16,
}
impl Preview {
    pub fn show(&mut self, ui: &mut Ui, a: Appearance) -> bool {
        use Status::*;
        let mut back = false;
        let now = ui.input(|i| i.time);
        let mut finished = false;
        let mut loading = None;
        let mut ready = None;
        if let Some(start) = self.retry_at {
            if now - start >= 1.6 {
                finished = true;
                self.status = Ready;
                self.retry_at = None;
            } else {
                ui.ctx()
                    .request_repaint_after(std::time::Duration::from_millis(50));
            }
        }
        let compact = ui.available_width() < 640.;
        ui.horizontal_wrapped(|ui| {
            if compact {
                ui.spacing_mut().item_spacing.x = 3.;
            }
            let choices = [
                (First, "首次使用"),
                (Loading, "加载中"),
                (Ready, "正常"),
                (Empty, "无数据"),
                (NoResults, "无匹配"),
                (Error, "出错"),
                (Offline, "离线"),
                (Disabled, "已禁用"),
            ];
            let mut next = None;
            let mut ids = choices.map(|_| Id::NULL);
            for (i, (state, label)) in choices.into_iter().enumerate() {
                let r = kit::button(
                    ui,
                    a,
                    label,
                    if self.status == state {
                        Button::Primary
                    } else {
                        Button::Quiet
                    },
                    None,
                );
                if state == Loading {
                    loading = Some(r.id);
                }
                if state == Ready {
                    ready = Some(r.id);
                    // Completing a retry must not pull focus back from another task.
                    if finished && ui.memory(|m| m.focused() == loading) {
                        r.request_focus();
                    }
                }
                kit::focus_ring(ui, a, &r);
                ui.ctx().accesskit_node_builder(r.id, |n| {
                    n.set_role(egui::accesskit::Role::RadioButton);
                    // Like segments(), radio items expose checked state to UI Automation.
                    n.set_toggled((self.status == state).into());
                });
                ids[i] = r.id;
                if r.clicked() {
                    next = Some(i);
                }
                if let Some(to) = kit::choice_key(ui, r.id, i, choices.len()) {
                    next = Some(to);
                }
            }
            if let Some(i) = next {
                self.status = choices[i].0;
                self.retry_at = None;
                ui.memory_mut(|m| m.request_focus(ids[i]));
                ui.ctx().request_repaint();
            }
        });
        ui.add_space(7.);
        let (title, detail, action) = match self.status {
            First => (
                "欢迎使用",
                "新建一条记录，开始整理创作计划。",
                Some("查看记录"),
            ),
            Loading => ("正在加载", "正在读取本地记录…", None),
            Ready => ("加载完成", "所有记录都已就绪。", Some("查看记录")),
            Empty => (
                "还没有记录",
                "添加第一条记录后，它会显示在这里。",
                Some("查看记录"),
            ),
            NoResults => (
                "没有匹配的记录",
                "换个关键词，或清空当前筛选。",
                Some("清空筛选"),
            ),
            Error => ("加载失败", "暂时无法读取记录。", Some("重试")),
            Offline => ("当前离线", "网络恢复后可以重新连接。", Some("重新连接")),
            Disabled => ("编辑已禁用", "当前记录仅供查看。", Some("查看记录")),
        };
        kit::panel(ui, a, vec2(ui.available_width(), 244.), |ui| {
            ui.add_space(if self.status == Loading { 45. } else { 24. });
            if kit::status_panel(ui, a, self.status, title, detail, action) {
                match self.status {
                    Error | Offline => {
                        self.status = Loading;
                        self.retry_at = Some(now);
                        if let Some(id) = loading {
                            ui.memory_mut(|m| m.request_focus(id));
                        }
                    }
                    NoResults => {
                        self.status = Ready;
                        if let Some(id) = ready {
                            ui.memory_mut(|m| m.request_focus(id));
                        }
                    }
                    _ => back = true,
                }
            }
            if self.status == Loading {
                ui.add_space(15.);
                kit::progress(
                    ui,
                    a,
                    "载入记录",
                    self.retry_at.map(|t| ((now - t) / 1.6) as f32),
                );
            }
        });
        ui.add_space(12.);
        kit::title(ui, a, "进度指示");
        kit::settings_card(ui, a, |ui| {
            kit::setting_row(ui, a, Icon::Sliders, "任务进度", true, |ui| {
                kit::range(ui, a, "任务进度", &mut self.progress, 0..=100, "%");
            });
            ui.add_space(5.);
            kit::progress(ui, a, "任务完成比例", Some(self.progress as f32 / 100.));
            ui.add_space(10.);
        });
        ui.label(
            RichText::new("此处仅演示界面状态，不会更改你的记录。")
                .size(a.caption as f32)
                .color(kit::color(a.muted)),
        );
        back
    }
}
