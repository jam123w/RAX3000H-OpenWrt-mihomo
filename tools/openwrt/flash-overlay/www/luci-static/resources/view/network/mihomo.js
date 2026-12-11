'use strict';
'require view';
'require rpc';
'require ui';
'require poll';

var callStatus = rpc.declare({ object: 'rax.mihomo', method: 'status' });
var callControl = rpc.declare({ object: 'rax.mihomo', method: 'control', params: ['action'] });
var callRedirect = rpc.declare({ object: 'rax.mihomo', method: 'redirect', params: ['state'] });
var callRead = rpc.declare({ object: 'rax.mihomo', method: 'read' });
var callWrite = rpc.declare({ object: 'rax.mihomo', method: 'write', params: ['text'] });
var callSubscribe = rpc.declare({ object: 'rax.mihomo', method: 'subscribe', params: ['url'] });

function failure(result) {
	if (result && result.code !== undefined && result.code !== 0)
		throw new Error(result.output || ('操作失败 (code ' + result.code + ')'));
	return result;
}

function description(state) {
	if (!state || !state.running)
		return '已停止';
	return state.redirect === 'on' ? '运行中，透明代理已开启' : '运行中，透明代理已关闭';
}

function row(title, control, desc) {
	return E('div', { 'class': 'cbi-value' }, [
		E('div', { 'class': 'cbi-value-title' }, title),
		E('div', { 'class': 'cbi-value-field' }, [ control,
			desc ? E('div', { 'class': 'cbi-value-description' }, desc) : '' ])
	]);
}

function button(title, style, click) {
	return E('button', { 'class': 'cbi-button ' + (style || 'cbi-button-action'), 'click': click }, title);
}

return view.extend({
	load: function() {
		return Promise.all([ callStatus(), callRead() ]);
	},

	render: function(data) {
		var state = data[0] || {};
		var text = (data[1] && data[1].text) || '';
		var readonly = !L.hasViewPermission();
		var buttons = [];

		var notify = function(error) {
			ui.addNotification(null, E('p', {}, error.message || String(error)), 'error');
		};
		var info = function(message) {
			ui.addNotification(null, E('p', {}, message), 'info');
		};
		var busy = function(value) {
			buttons.forEach(function(element) { element.disabled = value || readonly; });
		};

		var stateText = E('strong', {}, description(state));
		var log = E('pre', { 'style': 'display:none;white-space:pre-wrap;margin-top:.5em' }, '');

		var showLog = function(result) {
			var output = (result && result.output) || '';
			log.style.display = '';
			log.textContent = output || '(无输出)';
		};

		var refresh = function() {
			return callStatus().then(function(s) {
				state = s || state;
				stateText.textContent = description(state);
			});
		};

		var operate = function(promise, message) {
			busy(true);
			return promise.then(failure).then(function(result) {
				showLog(result);
				if (message) info(message);
				return refresh();
			}).then(function() {
				busy(false);
			}).catch(function(error) {
				busy(false);
				notify(error);
			});
		};

		var startButton = button('启动', 'cbi-button-apply', function() {
			operate(callControl('start'), '已请求启动');
		});
		var stopButton = button('停止', 'cbi-button-reset', function() {
			operate(callControl('stop'), '已请求停止');
		});
		var restartButton = button('重启', 'cbi-button-action', function() {
			operate(callControl('restart'), '已请求重启');
		});
		buttons.push(startButton, stopButton, restartButton);

		var urlInput = E('input', { 'type': 'text', 'style': 'width:100%',
			'placeholder': 'https://…/clash 订阅地址（Clash YAML）' });
		urlInput.disabled = readonly;

		var area = E('textarea', { 'rows': 26, 'spellcheck': 'false',
			'style': 'width:100%;font-family:monospace;font-size:12px' });
		area.value = text;
		area.disabled = readonly;

		var subscribeButton = button('下载并应用', 'cbi-button-apply', function() {
			var url = (urlInput.value || '').trim();
			if (!url) { info('请先填写订阅地址'); return; }
			busy(true);
			callSubscribe(url).then(failure).then(function(result) {
				showLog(result);
				info('订阅已应用');
				return callRead();
			}).then(function(result) {
				area.value = (result && result.text) || area.value;
				return refresh();
			}).then(function() {
				busy(false);
			}).catch(function(error) {
				busy(false);
				notify(error);
			});
		});
		buttons.push(subscribeButton);

		var saveButton = button('保存并重启', 'cbi-button-apply', function() {
			busy(true);
			callWrite(area.value).then(failure).then(function(result) {
				showLog(result);
				info('配置已保存并重启');
				return refresh();
			}).then(function() {
				busy(false);
			}).catch(function(error) {
				busy(false);
				notify(error);
			});
		});
		buttons.push(saveButton);

		var onButton = button('开启透明代理', 'cbi-button-apply', function() {
			operate(callRedirect('on'), '透明代理已开启');
		});
		var offButton = button('关闭', 'cbi-button-reset', function() {
			operate(callRedirect('off'), '透明代理已关闭');
		});
		buttons.push(onButton, offButton);

		var page = E('div', {}, [
			E('h2', {}, 'mihomo 代理'),
			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, '运行状态'),
				row('状态', stateText),
				row('版本', E('span', {}, state.version || '未知')),
				row('配置文件', E('code', {}, state.path || '/etc/mihomo/config.yaml')),
				row('服务控制', E('div', {}, [ startButton, ' ', stopButton, ' ', restartButton ]),
					'停止后，局域网内的代理与透明代理立即失效。')]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, '订阅'),
				E('div', { 'class': 'cbi-section-descr' },
					'只接受 Clash/Mihomo YAML 订阅；base64 的 v2ray 链接列表需要先转换。' +
					'下载后会先用 mihomo -t 校验，校验失败不会覆盖现有配置。'),
				row('订阅地址', E('div', {}, [ urlInput,
					E('div', { 'style': 'margin-top:.5em' }, [ subscribeButton ]) ]))]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, '配置'),
				E('div', { 'class': 'cbi-section-descr' },
					'直接编辑 ' + (state.path || '/etc/mihomo/config.yaml') +
					'，保存在 /plugins 上，重启与固件升级都不会丢。保存前会先校验。'),
				area,
				E('div', { 'style': 'margin-top:.5em' }, [ saveButton ])]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, '透明代理'),
				E('div', { 'class': 'cbi-section-descr' },
					'开启后，所有经过路由器的 TCP 连接和 DNS 查询都交给 mihomo；关闭即恢复普通路由。'),
				row('操作', E('div', {}, [ onButton, ' ', offButton ]))]),

			log
		]);

		poll.add(function() {
			return callStatus().then(function(s) {
				state = s || state;
				stateText.textContent = description(state);
			});
		}, 10);

		busy(false);
		return page;
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
